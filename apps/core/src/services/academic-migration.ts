import { createHash } from 'node:crypto';

import mongoose, { Types } from 'mongoose';
import { z } from 'zod';

import {
  AcademicIdentityModel,
  AcademicRaBindingModel,
} from '@/models/AcademicIdentity.js';
import { CommentModel } from '@/models/Comment.js';
import { EnrollmentModel } from '@/models/Enrollment.js';
import { GraduationHistoryModel } from '@/models/GraduationHistory.js';
import { HistoryModel } from '@/models/History.js';
import { StudentModel } from '@/models/Student.js';
import { UserModel } from '@/models/User.js';

const objectId = z
  .string()
  .regex(/^[a-f\d]{24}$/i)
  .transform((value) => value.toLowerCase());
export const academicMigrationSchema = z
  .object({
    entries: z
      .array(
        z
          .object({
            userId: objectId,
            ra: z.string().regex(/^\d+$/),
            evidenceRef: z.string().min(1),
            validFrom: z.string().datetime().optional(),
            validTo: z.string().datetime().optional(),
            // Explicit review can release a contested current RA without transferring data.
            releaseCurrentRa: z.boolean().default(false),
            expectedCurrentBindingId: objectId.nullable().optional(),
            continueOnNextSync: z.boolean().optional(),
            records: z.array(
              z
                .object({
                  collection: z.enum([
                    'alunos',
                    'enrollments',
                    'histories',
                    'historiesgraduations',
                  ]),
                  id: objectId,
                  recordKey: z.string().min(1).optional(),
                })
                .strict()
            ),
            // Authorship is reviewed separately; never inferred from RA or enrollment.
            commentIds: z.array(objectId).default([]),
          })
          .strict()
      )
      .min(1),
  })
  .strict();

const migrationModels = [
  StudentModel,
  EnrollmentModel,
  HistoryModel,
  GraduationHistoryModel,
] as const;

function validateContinuationKey(
  collection: string,
  key: string,
  document: Record<string, unknown>
) {
  if (collection === 'alunos') {
    if (key !== document.season)
      throw new Error('Reviewed Student key differs from season');
    return;
  }
  let parts: unknown;
  try {
    parts = JSON.parse(key);
  } catch {
    throw new Error('Reviewed record key must be canonical JSON');
  }
  if (JSON.stringify(parts) !== key)
    throw new Error('Reviewed record key must be canonical JSON');
  if (collection === 'enrollments') {
    const [year, quad, kind, source] = z
      .tuple([
        z.string().regex(/^\d{4}$/),
        z.enum(['1', '2', '3']),
        z.enum(['class', 'subject']),
        z.string().min(1),
      ])
      .parse(parts);
    const classCode = document.uf_cod_turma;
    const hasClass =
      typeof classCode === 'string' &&
      classCode !== '' &&
      !['-', '--'].includes(classCode);
    if (
      year !== String(document.year) ||
      quad !== String(document.quad) ||
      (hasClass ? kind !== 'class' || source !== classCode : kind !== 'subject')
    )
      throw new Error(
        'Reviewed Enrollment key differs from source period or class'
      );
  } else {
    const [course] = z.tuple([z.string().min(1), z.string()]).parse(parts);
    if (course !== String(document.curso).toLowerCase())
      throw new Error('Reviewed history key differs from course');
  }
}

export async function migrateAcademicOwnership(input: unknown, apply = false) {
  const manifest = academicMigrationSchema.parse(input);
  const seen = new Set<string>();
  const intervals: Array<{ ra: string; from: number; to: number }> = [];
  const continuingUsers = new Set<string>();
  for (const entry of manifest.entries) {
    if (entry.releaseCurrentRa && entry.expectedCurrentBindingId === undefined)
      throw new Error(
        'Release requires the reviewed current binding ID (or null for a legacy account)'
      );
    if (entry.continueOnNextSync) {
      if (
        entry.releaseCurrentRa ||
        entry.validTo ||
        continuingUsers.has(entry.userId)
      )
        throw new Error(
          'Continuation requires one open occurrence per account without RA release'
        );
      continuingUsers.add(entry.userId);
      const keys = new Set<string>();
      for (const record of entry.records) {
        if (!record.recordKey)
          throw new Error('Continuation requires reviewed record keys');
        const key = `${record.collection}:${record.recordKey}`;
        if (keys.has(key)) throw new Error('Duplicate reviewed record key');
        keys.add(key);
      }
    }
    if (entry.validFrom && entry.validTo && entry.validFrom >= entry.validTo)
      throw new Error('Invalid validity interval');
    if (entry.validFrom && entry.validTo) {
      const interval = {
        ra: entry.ra,
        from: Date.parse(entry.validFrom),
        to: Date.parse(entry.validTo),
      };
      if (
        intervals.some(
          (previous) =>
            previous.ra === interval.ra &&
            previous.from < interval.to &&
            interval.from < previous.to
        )
      ) {
        throw new Error('Reviewed validity intervals overlap');
      }
      intervals.push(interval);
    }
    for (const key of [
      ...entry.records.map((record) => `${record.collection}:${record.id}`),
      ...entry.commentIds.map((id) => `comments:${id}`),
    ]) {
      if (seen.has(key)) throw new Error('Duplicate document in manifest');
      seen.add(key);
    }
  }
  const manifestId = createHash('sha256')
    .update(JSON.stringify(manifest))
    .digest('hex');
  const db = mongoose.connection.db;
  if (!db) throw new Error('Database is not connected');
  // One transaction for validation + apply, including every reviewed document.
  const session = await mongoose.startSession();
  let records = 0;
  try {
    await session.withTransaction(async () => {
      records = 0;
      for (const [index, entry] of manifest.entries.entries()) {
        const user = await UserModel.findById(entry.userId).session(session);
        if (!user) throw new Error('Migration account not found');
        const evidenceRef = `migration:${manifestId}:${index}`;
        let binding = await AcademicRaBindingModel.findOne({
          evidenceRef,
        }).session(session);
        // Binding creation and the entire entry commit atomically, including release.
        const alreadyApplied = !!binding;
        if (
          entry.continueOnNextSync &&
          !alreadyApplied &&
          user.academicIdentityId
        ) {
          const existing = await AcademicRaBindingModel.exists({
            ownerIdentityId: user.academicIdentityId,
            status: { $in: ['pending', 'current'] },
          }).session(session);
          if (existing)
            throw new Error(
              'Account already has a pending or current occurrence'
            );
        }
        if (entry.validFrom && entry.validTo) {
          const overlap = await AcademicRaBindingModel.exists({
            institution: 'ufabc',
            ra: entry.ra,
            evidenceRef: { $ne: evidenceRef },
            validFrom: { $ne: null, $lt: new Date(entry.validTo) },
            validTo: { $ne: null, $gt: new Date(entry.validFrom) },
          }).session(session);
          if (overlap) throw new Error('Reviewed validity intervals overlap');
        }
        if (apply && !user.academicIdentityId) {
          const [identity] = await AcademicIdentityModel.create(
            [{ createdBy: user._id }],
            { session }
          );
          user.academicIdentityId = identity._id;
        }
        if (apply && !binding) {
          [binding] = await AcademicRaBindingModel.create(
            [
              {
                ownerIdentityId: user.academicIdentityId!,
                ra: entry.ra,
                status: entry.continueOnNextSync ? 'pending' : 'closed',
                verifiedAt: new Date(),
                closedAt: entry.continueOnNextSync ? null : new Date(),
                evidenceRef,
                validFrom: entry.validFrom ? new Date(entry.validFrom) : null,
                validTo: entry.validTo ? new Date(entry.validTo) : null,
              },
            ],
            { session }
          );
        }
        for (const record of entry.records) {
          const collection = db.collection(record.collection);
          const _id = new Types.ObjectId(record.id);
          const document = await collection.findOne({ _id }, { session });
          if (!document || String(document.ra) !== entry.ra)
            throw new Error(
              'Document missing or RA differs from reviewed evidence'
            );
          if (entry.continueOnNextSync)
            validateContinuationKey(
              record.collection,
              record.recordKey!,
              document
            );
          const alreadyAssigned =
            binding &&
            document.academicBindingId?.equals(binding._id) &&
            document.ownerIdentityId?.equals(user.academicIdentityId);
          if (
            !alreadyAssigned &&
            (document.ownerIdentityId ||
              document.academicBindingId ||
              document.ownershipStatus === 'confirmed')
          ) {
            throw new Error('Migration cannot overwrite existing ownership');
          }
          if (apply && binding && !alreadyAssigned) {
            await collection.updateOne(
              { _id },
              {
                $set: {
                  academicBindingId: binding._id,
                  ownerIdentityId: user.academicIdentityId,
                  ownershipStatus: 'confirmed',
                  sourceOperationId: evidenceRef,
                  ownershipEvidenceRef: entry.evidenceRef,
                  recordKey: entry.continueOnNextSync
                    ? record.recordKey
                    : `legacy:${record.id}`,
                  active: false,
                },
              },
              { session }
            );
          }
          records++;
        }
        for (const id of entry.commentIds) {
          const comment = await CommentModel.findById(id).session(session);
          if (
            !comment ||
            (comment.authorUserId &&
              comment.authorUserId.toString() !== user._id.toString())
          )
            throw new Error('Comment authorship conflict');
          const enrollment = await EnrollmentModel.findById(
            comment.enrollment
          ).session(session);
          const reviewedEnrollment = entry.records.some(
            (record) =>
              record.collection === 'enrollments' &&
              record.id === comment.enrollment?.toString()
          );
          if (
            !enrollment ||
            (!reviewedEnrollment &&
              !enrollment.ownerIdentityId?.equals(user.academicIdentityId))
          )
            throw new Error(
              'Comment enrollment is not owned by reviewed identity'
            );
          if (apply) {
            comment.authorUserId = user._id;
            await comment.save({ session });
          }
        }
        if (entry.releaseCurrentRa && !alreadyApplied) {
          const current = await AcademicRaBindingModel.findOne({
            ownerIdentityId: user.academicIdentityId,
            status: 'current',
            ra: entry.ra,
          }).session(session);
          if (
            (current?._id.toString() ?? null) !==
              entry.expectedCurrentBindingId ||
            (user.currentAcademicBindingId?.toString() ?? null) !==
              entry.expectedCurrentBindingId
          )
            throw new Error('Current binding changed since review');
          if (user.ra != null && String(user.ra) !== entry.ra)
            throw new Error('Current RA changed since review');
          if (apply) {
            if (current) {
              current.status = 'closed';
              current.closedAt = new Date();
              current.revision += 1;
              await current.save({ session });
              for (const model of migrationModels) {
                await model.collection.updateMany(
                  { academicBindingId: current._id },
                  { $set: { active: false } },
                  { session }
                );
              }
            }
            user.set({
              ra: null,
              currentAcademicBindingId: null,
              academicVerifiedAt: new Date(),
            });
          }
        }
        if (apply) {
          // Serialize review with sync even when the account already has an identity.
          user.increment();
          await user.save({ session });
        }
      }
      // Dry run makes no writes, including identities or bindings.
    });
  } finally {
    await session.endSession();
  }
  return {
    manifestId,
    applied: apply,
    entries: manifest.entries.length,
    records,
  };
}
