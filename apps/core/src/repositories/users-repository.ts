import { UserModel, type UserDocument } from '@/models/User.js';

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

  async save(user: UserDocument) {
    this.logger.debug({ userId: user._id }, 'Saving user');

    return await user.save();
  }
}
