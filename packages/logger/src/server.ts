import { pino, stdSerializers, type Logger } from 'pino'

import { REDACT_OPTIONS } from './redaction'

export type Env = 'dev' | 'production'

const SESSION_PATHS = ['data.session.sessKey', 'data.session.sessionId']

const DEFAULT_LEVEL: Record<Env, string> = { dev: 'debug', production: 'info' }

export function createServerLogger(env: Env, level?: string) {
  const consoleTarget = env === 'dev'
    ? {
        target: 'pino-pretty',
        options: {
          destination: 1,
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
          messageKey: 'message',
        },
        level: 'info' as const,
      }
    : { target: 'pino/file', options: { destination: 1 } }

  const axiomTarget = process.env.AXIOM_TOKEN && process.env.AXIOM_DATASET
    ? {
        target: '@axiomhq/pino',
        options: {
          dataset: process.env.AXIOM_DATASET,
          token: process.env.AXIOM_TOKEN,
        },
      }
    : null

  const levelOption = level ?? DEFAULT_LEVEL[env]
  const targets = [consoleTarget, axiomTarget].filter(
    (t): t is NonNullable<typeof t> => t != null
  )

  const pinoOptions: Record<string, unknown> = {
    level: levelOption,
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [...REDACT_OPTIONS.paths, ...SESSION_PATHS],
      censor: REDACT_OPTIONS.censor,
    },
    messageKey: 'message',
    serializers: {
      error: stdSerializers.err,
      err: stdSerializers.err,
    },
  }

  if (targets.length > 0) {
    pinoOptions.transport = { targets }
  }

  return pino(pinoOptions) as Logger
}
