import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const LoginSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(1),
});

export class LoginDto extends createZodDto(LoginSchema) {}
