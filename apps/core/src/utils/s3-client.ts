import type { S3Client } from '@aws-sdk/client-s3';

import { ProcessSingleton } from '@/utils/process-singleton.js';

export const s3Client = new ProcessSingleton<S3Client>('s3-client');
