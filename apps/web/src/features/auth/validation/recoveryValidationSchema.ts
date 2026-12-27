import { z } from 'zod';

import { raSchema } from './signUpValidationSchema';

export const recoverySchema = z.object({
  ra: raSchema,
});
