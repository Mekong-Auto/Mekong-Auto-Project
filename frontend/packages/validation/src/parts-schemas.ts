import { z } from 'zod';

export const backorderSchema = z.object({
  partId: z.string().min(1),
  quantityOrdered: z.number().int().positive(),
});
