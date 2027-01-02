import { defineJob } from '@next/queues/client';
import z from 'zod';

import { JOB_NAMES, PARSER_WEBHOOK_SUPPORTED_EVENTS } from '@/constants.js';
import type { TeacherDocument } from '@/models/Teacher.js';
import { TeacherModel } from '@/models/Teacher.js';
import { normalizeName } from '@/utils/teacher-matching.js';
import { TeacherCreatedEventSchema } from '@/schemas/v2/webhook/ufabc-parser.js';

type IncomingTeacher = {
  teacherKey: string;
  name: string;
  siape?: string;
};

function throwLinkConflict(kind: string, teacherKey: string): never {
  throw new Error(
    `Teacher link conflict (${kind}) for teacherKey ${teacherKey}`
  );
}

function hasSiapeConflict(
  existingSiape?: string | null,
  incomingSiape?: string | null
): boolean {
  if (existingSiape == null || existingSiape === '') {
    return false;
  }
  if (incomingSiape == null || incomingSiape === '') {
    return false;
  }
  return existingSiape !== incomingSiape;
}

function getAliasValues(name: string) {
  return [normalizeName(name), name.toLowerCase()];
}

async function linkTeacher(teacher: TeacherDocument, data: IncomingTeacher) {
  if (teacher.externalKey != null) {
    throwLinkConflict('externalKey', data.teacherKey);
  }

  const updates: Record<string, string> = {
    externalKey: data.teacherKey,
    name: data.name,
  };
  if (data.siape != null) {
    updates.siape = data.siape;
  }

  await teacher.updateOne({
    $addToSet: {
      alias: { $each: getAliasValues(data.name) },
    },
    $set: updates,
  });
  return teacher;
}

async function findUnlinkedTeachersMatchingName(
  normalizedName: string
): Promise<TeacherDocument[]> {
  const unlinkedTeachers = await TeacherModel.find({ externalKey: null });
  const matches: TeacherDocument[] = [];

  for (const candidate of unlinkedTeachers) {
    if (normalizeName(candidate.name) === normalizedName) {
      matches.push(candidate);
      continue;
    }

    for (const candidateAlias of candidate.alias) {
      if (candidateAlias === normalizedName) {
        matches.push(candidate);
        break;
      }
    }
  }

  return matches;
}

export const teacherCreatedJob = defineJob(JOB_NAMES.TEACHER_CREATED)
  .input(
    z.object({
      data: TeacherCreatedEventSchema.shape.data,
      deliveryId: z.uuid().describe('Unique webhook delivery ID'),
      event: z.enum(PARSER_WEBHOOK_SUPPORTED_EVENTS),
      timestamp: z.string().describe('Event timestamp'),
    })
  )
  .handler(async ({ job, logger }) => {
    const { data } = job.data;
    const { teacherKey, name, siape } = data;

    const teacherByExternalKey = await TeacherModel.findOne({
      externalKey: teacherKey,
    });
    if (teacherByExternalKey) {
      logger.info({ teacherKey }, 'Updating teacher by externalKey');
      await teacherByExternalKey.updateOne({
        $addToSet: {
          alias: { $each: getAliasValues(name) },
        },
        $set: { name, siape },
      });
      return { teacher: teacherByExternalKey };
    }

    if (siape != null) {
      const teacherBySiape = await TeacherModel.findOne({ siape });
      if (teacherBySiape) {
        logger.info({ teacherKey }, 'Linking teacher by siape');
        await linkTeacher(teacherBySiape, { name, siape, teacherKey });
        return { teacher: teacherBySiape };
      }
    }

    const normalizedName = normalizeName(name);
    const nameMatches = await findUnlinkedTeachersMatchingName(normalizedName);

    if (nameMatches.length > 1) {
      throwLinkConflict('duplicate name', teacherKey);
    }

    if (nameMatches.length === 1) {
      const [matchedTeacher] = nameMatches;

      if (hasSiapeConflict(matchedTeacher.siape, siape)) {
        throwLinkConflict('siape', teacherKey);
      }

      logger.info({ teacherKey }, 'Linking teacher by normalized name');
      await linkTeacher(matchedTeacher, { name, siape, teacherKey });
      return { teacher: matchedTeacher };
    }

    logger.info({ teacherKey }, 'Creating new teacher');
    const newTeacher = await TeacherModel.create({
      externalKey: teacherKey,
      name,
      siape,
    });
    return { teacher: newTeacher };
  });
