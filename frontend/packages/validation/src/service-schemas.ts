import { z } from 'zod';

export const appointmentSchema = z.object({
  vin: z.string().length(17),
  appointmentDate: z.string().min(1),
  serviceType: z.string().min(1),
});
