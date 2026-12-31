import { UFABC_EMAIL_DOMAINS } from '@/constants.js';
import { UserModel } from '@/models/User.js';
import type { UserDocument } from '@/models/User.js';

import { BaseRepository } from './base-repository.js';

export class UsersRepository extends BaseRepository {
  async findByEmail(email: string) {
    this.logger.debug('Finding user by email');

    return await UserModel.findOne({ email });
  }

  async findById(userId: string) {
    this.logger.debug({ userId }, 'Finding user by id');

    return await UserModel.findById(userId);
  }

  async findByRa(ra: number) {
    this.logger.debug('Finding user by ra');

    return await UserModel.findOne({ ra });
  }

  async findRaByLogin(login: string) {
    this.logger.debug({ login }, 'Finding user ra by login');

    const candidateEmails: string[] = [];
    for (const domain of UFABC_EMAIL_DOMAINS) {
      candidateEmails.push(`${login}@${domain}`);
    }

    const user = await UserModel.findOne({
      email: { $in: candidateEmails },
    });

    return user?.ra ?? null;
  }

  async save(user: UserDocument) {
    this.logger.debug({ userId: user._id }, 'Saving user');

    return await user.save();
  }

  async countWithRa() {
    this.logger.debug('Counting users with ra');

    return await UserModel.countDocuments({ ra: { $exists: true } });
  }
}
