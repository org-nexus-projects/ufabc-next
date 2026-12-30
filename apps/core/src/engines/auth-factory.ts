import { UnexpectedError } from '@/errors/custom-errors.js';
import type { AppContext } from '@/utils/context.js';

import type {
  AuthEngine,
  AuthJwt,
  RequestAuthEngine,
} from './auth/auth-engine.js';
import { InternalTokenAuthEngine } from './auth/internal-token-auth-engine.js';
import { ParserWebhookAuthEngine } from './auth/parser-webhook-auth-engine.js';
import { StudentAuthEngine } from './auth/student-auth-engine.js';
import { WebAuthEngine } from './auth/web-auth-engine.js';
import { WhatsappAuthEngine } from './auth/whatsapp-auth-engine.js';

export type RequestAuthFlow =
  | 'web'
  | 'student'
  | 'internal-token'
  | 'parser-webhook';

export type AuthFlow = RequestAuthFlow | 'whatsapp';

type AuthEngineConstructor = new (
  context: AppContext,
  jwt: AuthJwt
) => AuthEngine;

export class AuthFactory {
  private readonly context: AppContext;
  private readonly engines: Record<AuthFlow, AuthEngineConstructor>;
  private readonly jwt: AuthJwt;

  constructor(context: AppContext, jwt: AuthJwt) {
    this.context = context;
    this.jwt = jwt;
    this.engines = {
      'internal-token': InternalTokenAuthEngine,
      'parser-webhook': ParserWebhookAuthEngine,
      student: StudentAuthEngine,
      web: WebAuthEngine,
      whatsapp: WhatsappAuthEngine,
    };
  }

  getEngine(flow: 'web'): WebAuthEngine;
  getEngine(flow: 'student'): StudentAuthEngine;
  getEngine(flow: 'whatsapp'): WhatsappAuthEngine;
  getEngine(flow: RequestAuthFlow): RequestAuthEngine;
  getEngine(flow: AuthFlow): AuthEngine;
  getEngine(flow: AuthFlow): AuthEngine {
    const Engine = this.engines[flow];

    if (Engine === undefined) {
      throw new UnexpectedError();
    }

    return new Engine(this.context, this.jwt);
  }
}
