import type { Types } from 'mongoose';

import { SubjectModel } from '@/models/Subject.js';

import { BaseRepository } from './base-repository.js';
import type { BaseRepositoryOptions } from './base-repository.js';

export type SubjectAliasRow = {
  _id: Types.ObjectId;
  name: string;
  alias: string[];
};

export type SubjectsLookup = {
  findAliasIndex(): Promise<SubjectAliasRow[]>;
};

export class SubjectsRepository extends BaseRepository {
  constructor(options: BaseRepositoryOptions = {}) {
    super(options);
  }

  async findAliasIndex(): Promise<SubjectAliasRow[]> {
    this.logger.debug('Loading subject alias index');

    return await SubjectModel.find({})
      .select({ alias: 1, name: 1 })
      .lean<SubjectAliasRow[]>();
  }
}
