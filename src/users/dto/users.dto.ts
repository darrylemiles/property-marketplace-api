import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { RegisterSchema } from '../../auth/dto/register.dto.js';
import { UserStatus } from '../../generated/prisma/client.js';

export class UpdateProfileDto extends createZodDto(
  RegisterSchema.pick({ firstName: true, lastName: true })
    .partial()
    .refine((value) => Object.keys(value).length > 0, 'No fields to update'),
) {}

export class ChangePasswordDto extends createZodDto(
  z.strictObject({
    currentPassword: z.string().min(1),
    newPassword: RegisterSchema.shape.password,
  }),
) {}

export class DeactivateDto extends createZodDto(
  z.strictObject({ password: z.string().min(1) }),
) {}

export class ListUsersDto extends createZodDto(
  z.strictObject({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    q: z.string().trim().min(1).max(100).optional(),
    status: z.enum(UserStatus).optional(),
  }),
) {}

export class ModerateUserDto extends createZodDto(
  z.strictObject({ reason: z.string().trim().min(1).max(500) }),
) {}
