import { createServerLogger } from '@next/logger/server'

import { Config } from '@/config.js'

const env = process.env.NODE_ENV === 'production' ? 'production' : 'dev'

export const logger = createServerLogger(env, Config.LOG_LEVEL)
