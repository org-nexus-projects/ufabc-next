import { UFABC_EMAIL_DOMAINS } from '@/constants.js';
import { UserModel } from '@/models/User.js';
import type { User, UserDocument } from '@/models/User.js';
import { escapeRegex } from '@/utils/escape-regex.js';

import { BaseRepository } from './base-repository.js';

export class UsersRepository extends BaseRepository {
  async createUser(user: Partial<User>) {
    this.logger.debug('Creating user');

    return await UserModel.create(user);
  }

  async findByEmail(email: string) {
    this.logger.debug('Finding user by email');

    return await UserModel.findOne({ email });
  }

  async findConfirmedByEmail(email: string) {
    this.logger.debug('Finding confirmed user by email');

    return await UserModel.findOne({ confirmed: true, email });
  }

  async findConfirmedByStudentLogin(login: string) {
    this.logger.debug('Finding confirmed student user by login');

    const escapedLogin = escapeRegex(login);
    return await UserModel.findOne({
      confirmed: true,
      email: new RegExp(`^${escapedLogin}@aluno\\.ufabc\\.edu\\.br$`, 'i'),
    });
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
