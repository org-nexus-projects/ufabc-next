import { camelCase, startCase } from 'lodash-es';

import { SubjectModel, type SubjectDocument } from '@/models/Subject.js';

import { normalizeText } from './enrollment-upsert.js';

/**
 * Finds the subject with this exact name, ignoring case and accents.
 * The code only widens the candidates: several subjects can share one code,
 * so a code match alone does not identify the subject.
 */
export async function findSubjectByName(
  name: string,
  subjectCode: string
): Promise<SubjectDocument | null> {
  const candidates = await SubjectModel.find({
    $or: [
      { search: startCase(camelCase(name)) },
      { uf_subject_code: subjectCode },
    ],
  });
  const normalizedName = normalizeText(name);

  for (const candidate of candidates) {
    if (normalizeText(candidate.name) === normalizedName) {
      return candidate;
    }
  }

  return null;
}

export async function findOrCreateSubject(
  name: string,
  credits: number,
  subjectCode: string
): Promise<SubjectDocument> {
  // Strategy 1: Exact code match
  let subject = await SubjectModel.findOne({
    uf_subject_code: { $in: [subjectCode] },
  });

  if (subject) {
    return subject;
  }

  // Strategy 2: Name + credits match (case-insensitive)
  const normalizedName = name.toLowerCase().trim();
  subject = await SubjectModel.findOne({
    name: { $regex: `^${normalizedName}$`, $options: 'i' },
    creditos: credits,
  });

  if (subject) {
    // Add new code to existing subject if not already present
    if (!subject.uf_subject_code.includes(subjectCode)) {
      subject.uf_subject_code.push(subjectCode);
      await subject.save();
    }
    return subject;
  }

  // Strategy 3: Fuzzy name match (for subjects with slight name variations)
  subject = await SubjectModel.findOne({
    $text: { $search: name },
    creditos: credits,
  });

  if (subject) {
    // Add new code to existing subject if not already present
    if (!subject.uf_subject_code.includes(subjectCode)) {
      subject.uf_subject_code.push(subjectCode);
      await subject.save();
    }
    return subject;
  }

  // Strategy 4: Create new subject
  return await SubjectModel.create({
    name,
    creditos: credits,
    uf_subject_code: [subjectCode],
    search: startCase(camelCase(name)),
  });
}
