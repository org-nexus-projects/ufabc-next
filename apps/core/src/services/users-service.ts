import { currentQuad } from '@next/utils';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import {
  JOB_NAMES,
  PENDING_ACCOUNT_TTL_MS,
  UFABC_EMAIL_DOMAINS,
} from '@/constants.js';
import { AccountTokenDomain } from '@/domains/account-token-domain.js';
import type { AuthJwt } from '@/engines/auth/auth-engine.js';
import type { WebAuthEngine } from '@/engines/auth/web-auth-engine.js';
import { AuthFactory } from '@/engines/auth-factory.js';
import {
  InvalidConfirmationToken,
  StudentAlreadyRegistered,
  StudentHasUfabcContract,
  StudentNotFound,
  UserAlreadyConfirmed,
  UserNotFound,
} from '@/errors/custom-errors.js';
import { UserMapper } from '@/mappers/user-mapper.js';
import { StudentsRepository } from '@/repositories/students-repository.js';
import { UsersRepository } from '@/repositories/users-repository.js';
import type { AppContext } from '@/utils/context.js';
import { maskEmail } from '@/utils/mask-email.js';

import { BaseService } from './base-service.js';

export class UsersService extends BaseService {
  private readonly accountTokenDomain = new AccountTokenDomain();
  private readonly mapper = new UserMapper();
  private readonly parserConnector: UfabcParserConnector;
  private readonly queueConnector: QueueConnector;
  private readonly webAuthEngine: WebAuthEngine;
  private readonly studentsRepository: StudentsRepository;
  private readonly usersRepository: UsersRepository;

  constructor(context: AppContext, jwt: AuthJwt) {
    super(context);
    this.parserConnector = new UfabcParserConnector(context);
    this.queueConnector = new QueueConnector(context);
    this.studentsRepository = new StudentsRepository(context);
    this.usersRepository = new UsersRepository(context);
    this.webAuthEngine = new AuthFactory(context, jwt).getEngine('web');
  }

  async signUp(userId: string, ra: string) {
    const user = await this.usersRepository.findById(userId);

    if (user === null) {
      throw new UserNotFound();
    }

    if (
      user.confirmed &&
      user.ra !== undefined &&
      user.ra !== null &&
      user.ra !== 0
    ) {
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
      return { token: this.webAuthEngine.issueToken(user) };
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

    if (
      user === null ||
      user.email === null ||
      user.email === undefined ||
      user.email === '' ||
      !user.confirmed
    ) {
      this.logger.info('No confirmed account to recover');
      return;
    }

    await this.queueConnector.dispatch(JOB_NAMES.SEND_EMAIL, {
      email: user.email,
      kind: 'Recover',
      userId: user._id.toString(),
    });
  }

  async getAccountInfo(userId: string) {
    const user = await this.usersRepository.findById(userId);

    if (user === null) {
      throw new UserNotFound();
    }

    let isSynced = false;
    if (user.ra !== undefined && user.ra !== null) {
      const season = currentQuad();
      isSynced = await this.studentsRepository.existsByRaAndSeason(
        user.ra,
        season
      );
    }

    return this.mapper.toInfoResponse(user, isSynced);
  }

  async findByRa(ra: string) {
    const user = await this.usersRepository.findByRa(Number(ra));

    if (user === null) {
      throw new UserNotFound();
    }

    return this.mapper.toRaResponse(user);
  }

  createGoogleLink(userId: string) {
    return this.mapper.toGoogleLinkResponse(
      this.accountTokenDomain.createGoogleLinkToken(userId)
    );
  }

  async resendConfirmationEmail(userId: string) {
    const user = await this.usersRepository.findById(userId);

    if (
      user === null ||
      !user.active ||
      user.confirmed ||
      user.email === null ||
      user.email === undefined ||
      user.email === ''
    ) {
      throw new UserNotFound();
    }

    await this.queueConnector.dispatch(JOB_NAMES.SEND_EMAIL, {
      email: user.email,
      kind: 'Confirmation',
      userId: user._id.toString(),
    });

    return this.mapper.toMessageResponse('E-mail enviado com sucesso');
  }

  async confirmAccount(token: string) {
    const email = this.accountTokenDomain.readConfirmationEmail(token);

    if (email === null) {
      throw new InvalidConfirmationToken();
    }

    const user = await this.usersRepository.findByEmail(email);

    if (user === null) {
      throw new UserNotFound();
    }

    user.confirmed = true;
    user.expiresAt = null;
    const confirmedUser = await this.usersRepository.save(user);

    return this.mapper.toSessionResponse(
      this.webAuthEngine.issueToken(confirmedUser)
    );
  }

  async deactivateAccount(userId: string) {
    const user = await this.usersRepository.findById(userId);

    if (user === null) {
      throw new UserNotFound();
    }

    user.active = false;
    await this.usersRepository.save(user);

    return this.mapper.toMessageResponse('Foi bom te ter aqui =)');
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
