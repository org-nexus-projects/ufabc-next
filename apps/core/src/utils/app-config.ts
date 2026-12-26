import type { Config } from '@/plugins/external/config.js';
import { ProcessSingleton } from '@/utils/process-singleton.js';

export const appConfig = new ProcessSingleton<Config>('app-config');
