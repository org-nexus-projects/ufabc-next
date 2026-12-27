import { UserModel } from '@/models/User.js';

import { BaseRepository } from './base-repository.js';

export class UsersRepository extends BaseRepository {
  async findByEmail(email: string) {
    this.logger.debug('Finding user by email');

    return await UserModel.findOne({ email });
  }
}
