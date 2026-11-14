import { z } from 'zod';

export const leadSchema = z.object({
  fullName: z.string().min(1),
  phone: z.string().min(8),
  source: z.string().min(1),
});
