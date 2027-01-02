import { z } from 'zod';

export const helpFormSchema = z.object({
  email: z.string().email(),
  ra: z.string(),
  problemTitle: z
    .string()
    .max(120)
    .meta({ description: 'pequeno titulo explicando o problema' }),
  problemDescription: z
    .string()
    .max(5000)
    .meta({ description: 'descrição do problema' }),
  imageBuffer: z.string().optional(),
  imageFilename: z.string().optional(),
  imageMimeType: z.string().optional(),
});

export type HelpForm = z.infer<typeof helpFormSchema>;

export const helpRequestResponseSchema = z.object({
  success: z.literal(true),
});
