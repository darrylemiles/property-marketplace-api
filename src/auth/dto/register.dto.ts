import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { LoginSchema } from './login.dto.js';

export const RegisterSchema = LoginSchema.extend({
  password: z.string().min(12).max(128),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
});

export class RegisterDto extends createZodDto(RegisterSchema) {}
