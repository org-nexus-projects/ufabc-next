import { camelCase, startCase } from 'lodash-es';

import { SubjectModel, type SubjectDocument } from '@/models/Subject.js';

export async function findOrCreateSubject(
  name: string,
  credits: number,
  subjectCode: string
): Promise<SubjectDocument> {
  const subjectWithCode = await SubjectModel.findOne({
    uf_subject_code: subjectCode,
  });
  if (subjectWithCode) {
    return subjectWithCode;
  }

  // `search` is the name without accents, case or punctuation, and is unique
  const search = startCase(camelCase(name));
  const subjectWithName = await SubjectModel.findOne({ search });
  if (subjectWithName) {
    subjectWithName.uf_subject_code.push(subjectCode);
    await subjectWithName.save();
    return subjectWithName;
  }

  return await SubjectModel.create({
    name,
    creditos: credits,
    uf_subject_code: [subjectCode],
    search,
  });
}
