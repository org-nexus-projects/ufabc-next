import type { FastifyInstance } from 'fastify';
import type { Types } from 'mongoose';

import {
  RECENT_RA_CHANGE_WINDOW_DAYS,
  SIGAA_STUDENT_SYNC_CACHE_TTL_MS,
  UFABC_EMAIL_DOMAINS,
} from '@/constants.js';
import { EnrollmentModel } from '@/models/Enrollment.js';
import { GraduationHistoryModel } from '@/models/GraduationHistory.js';
import { HistoryModel } from '@/models/History.js';
import { StudentModel } from '@/models/Student.js';
import { UserModel, UserRaHistoryModel } from '@/models/User.js';
import type { UserDocument } from '@/models/User.js';
import { BaseService } from '@/services/base-service.js';
import type { BaseServiceOptions } from '@/services/base-service.js';

type SigaaSession = { sessionId: string; viewId: string };

export class StudentService extends BaseService {
  private readonly app: FastifyInstance;  
  constructor(
    app: FastifyInstance,
    options: BaseServiceOptions = {}
) {
    super(options);
    this.app = app
    
  }

  async syncFromSigaa(
    params: { ra: number; login: string },
    sigaaSession: SigaaSession
  ) {
    const { ra, login } = params;
    const studentEmail = `${login}@${UFABC_EMAIL_DOMAINS[0]}`;

    const user = await UserModel.findOne({ email: studentEmail });

    if (!user) {
      this.logger.warn(
        { outcome: 'not_found' },
        'user not found for sigaa sync'
      );
      return {
        message: `Usuário não encontrado para o e-mail ${studentEmail}`,
        status: 'not_found',
      } as const;
    }

    const cacheKey = `http:students:sigaa:${ra}`;
    let studentSync = await this.app.db.StudentSync.findOne({ ra: String(ra) });
    const cached = await this.app.redis.get(cacheKey);

    if (cached && studentSync?.status === 'completed') {
      this.logger.debug({ outcome: 'cached' }, 'student already synced');
      return { cacheKey, status: 'cached' } as const;
    }

    const connector = this.app.createUfabcParserConnector(this.globalTraceId);
    await connector.syncStudent({
      requesterKey: this.app.config.UFABC_PARSER_REQUESTER_KEY,
      sessionId: sigaaSession.sessionId,
      viewId: sigaaSession.viewId,
    });

    if (!studentSync) {
      studentSync = await this.app.db.StudentSync.create({
        ra: String(ra),
        status: 'created',
        timeline: [{ metadata: { login }, status: 'created' }],
      });
    }

    await studentSync.transition('awaiting', { login, source: 'sigaa' });
    await this.app.redis.set(
      cacheKey,
      login,
      'PX',
      SIGAA_STUDENT_SYNC_CACHE_TTL_MS
    );

    return { data: { login, ra: String(ra) }, status: 'success' } as const;
  }

  async syncUserRa(user: UserDocument, newRa: number) {
    if (user.ra === newRa) {
      await this.recordRa(user._id, newRa, 'current');
      return null;
    }

    const conflict = await UserModel.findOne({
      _id: { $ne: user._id },
      ra: newRa,
    });

    if (conflict) {
      const isRecentChange =
        Date.now() - conflict.updatedAt.getTime() <
        RECENT_RA_CHANGE_WINDOW_DAYS * 24 * 60 * 60 * 1000;

      if (isRecentChange) {
        return {
          message:
            'Este RA está associado a um usuário atualizado recentemente. A reatribuição automática foi bloqueada.',
          status: 'conflict',
        } as const;
      }

      if (conflict.ra !== null && conflict.ra !== undefined) {
        await this.recordRa(conflict._id, conflict.ra, 'replaced');
        await this.deactivateRecordsForRa(conflict.ra);
      }
      await UserModel.updateOne({ _id: conflict._id }, { $set: { ra: null } });
    }

    const previousRa = user.ra;
    if (previousRa !== null && previousRa !== undefined) {
      await this.recordRa(user._id, previousRa, 'replaced');
      await this.activateRecordsForRa(previousRa);
    }

    user.ra = newRa;
    await user.save();
    await this.recordRa(user._id, newRa, 'current');
    this.logger.info(
      { userId: user._id, outcome: 'updated', raChanged: true },
      'user ra sync'
    );

    return null;
  }

  private async recordRa(
    userId: Types.ObjectId,
    ra: number,
    status: 'current' | 'replaced'
  ) {
    await UserRaHistoryModel.updateOne(
      { user_id: userId, ra },
      { $set: { status } },
      { upsert: true }
    );
  }

  private async deactivateRecordsForRa(ra: number) {
    await Promise.all([
      EnrollmentModel.updateMany({ ra }, { $set: { active: false } }),
      HistoryModel.updateMany({ ra }, { $set: { active: false } }),
      GraduationHistoryModel.updateMany({ ra }, { $set: { active: false } }),
      StudentModel.updateMany({ ra }, { $set: { active: false } }),
    ]);
  }

  private async activateRecordsForRa(ra: number) {
    await Promise.all([
      EnrollmentModel.updateMany({ ra }, { $set: { active: true } }),
      HistoryModel.updateMany({ ra }, { $set: { active: true } }),
      GraduationHistoryModel.updateMany({ ra }, { $set: { active: true } }),
      StudentModel.updateMany({ ra }, { $set: { active: true } }),
    ]);
  }
}
