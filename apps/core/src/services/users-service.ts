import type { FastifyInstance } from 'fastify';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import {
  JOB_NAMES,
  PENDING_ACCOUNT_TTL_MS,
  UFABC_EMAIL_DOMAINS,
} from '@/constants.js';
import { SessionDomain } from '@/domains/session-domain.js';
import {
  UserAlreadyConfirmed,
  UserNotFound,
  StudentAlreadyRegistered,
  StudentHasUfabcContract,
  StudentNotFound,
} from '@/errors/custom-errors.js';
import { UsersRepository } from '@/repositories/users-repository.js';
import type { AppContext } from '@/utils/context.js';
import { maskEmail } from '@/utils/mask-email.js';

import { BaseService } from './base-service.js';

type UsersServiceOptions = { jwt: FastifyInstance['jwt'] };

export class UsersService extends BaseService {
  private readonly parserConnector: UfabcParserConnector;
  private readonly queueConnector: QueueConnector;
  private readonly sessionDomain: SessionDomain;
  private readonly usersRepository: UsersRepository;

  constructor(context: AppContext, { jwt }: UsersServiceOptions) {
    super(context);
    this.parserConnector = new UfabcParserConnector(context);
    this.queueConnector = new QueueConnector(context);
    this.sessionDomain = new SessionDomain(jwt);
    this.usersRepository = new UsersRepository(context);
  }

  async signUp(userId: string, ra: string) {
    const user = await this.usersRepository.findById(userId);

    if (user === null) {
      throw new UserNotFound();
    }

    if (user.confirmed && user.ra) {
      throw new UserAlreadyConfirmed();
    }

    const email = await this.findInstitutionalEmail(ra);
    const raOwner = await this.usersRepository.findByRa(Number(ra));
    const emailOwner = await this.usersRepository.findByEmail(email);

    for (const owner of [raOwner, emailOwner]) {
      if (owner !== null && !owner._id.equals(user._id)) {
        throw new StudentAlreadyRegistered();
      }
    }

    const ownsEmail = user.oauth?.email?.toLowerCase() === email;

    user.ra = Number(ra);
    user.email = email;
    user.confirmed = ownsEmail;
    user.expiresAt = ownsEmail
      ? null
      : new Date(Date.now() + PENDING_ACCOUNT_TTL_MS);
    await this.usersRepository.save(user);

    if (ownsEmail) {
      return { token: this.sessionDomain.createToken(user) };
    }

    await this.queueConnector.dispatch(JOB_NAMES.SEND_EMAIL, {
      email,
      kind: 'Confirmation',
      userId: user._id.toString(),
    });

    return { maskedEmail: maskEmail(email) };
  }

  async recover(ra: string) {
    const user = await this.usersRepository.findByRa(Number(ra));

    if (!user?.email || !user.confirmed) {
      this.logger.info('No confirmed account to recover');
      return;
    }

    await this.queueConnector.dispatch(JOB_NAMES.SEND_EMAIL, {
      email: user.email,
      kind: 'Recover',
      userId: user._id.toString(),
    });
  }

  private async findInstitutionalEmail(ra: string) {
    const student = await this.parserConnector.getStudentCourses(ra);
    const teacher = await this.parserConnector.getTeacher(student.login);

    if (teacher !== null) {
      throw new StudentHasUfabcContract();
    }

    for (const domain of UFABC_EMAIL_DOMAINS) {
      for (const email of student.email) {
        const normalizedEmail = email.toLowerCase();

        if (normalizedEmail.endsWith(`@${domain}`)) {
          return normalizedEmail;
        }
      }
    }

    throw new StudentNotFound();
  }
}
