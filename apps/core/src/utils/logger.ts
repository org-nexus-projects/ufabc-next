import { createServerLogger } from '@next/logger/server'

import { Config } from '@/config.js'

const env = Config.NODE_ENV === 'prod' ? 'production' : 'dev'

export const logger = createServerLogger(env, Config.LOG_LEVEL)
