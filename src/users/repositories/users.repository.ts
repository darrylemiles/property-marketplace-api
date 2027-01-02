import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  ModerationActionType,
  Prisma,
  UserStatus,
} from '../../generated/prisma/client.js';

// An allowlist keeps the password hash out of authenticated requests.
const profileSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  status: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
    });
  }

  async findProfileById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: profileSelect,
    });
  }

  async findPasswordHash(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { passwordHash: true },
    });
    return user?.passwordHash;
  }

  async findPublicById(id: string) {
    return this.prisma.user.findFirst({
      where: { id, status: 'ACTIVE' },
      select: { id: true, firstName: true, lastName: true },
    });
  }

  async findMany(options: {
    skip: number;
    take: number;
    q?: string;
    status?: UserStatus;
  }) {
    const { skip, take, q, status } = options;
    const contains = { contains: q, mode: 'insensitive' as const };
    const where: Prisma.UserWhereInput = {
      status,
      OR: q
        ? [{ email: contains }, { firstName: contains }, { lastName: contains }]
        : undefined,
    };
    return this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: profileSelect,
      }),
      this.prisma.user.count({ where }),
    ]);
  }

  async updateProfile(
    id: string,
    data: { firstName?: string; lastName?: string },
  ) {
    return this.prisma.user.update({
      where: { id },
      data,
      select: profileSelect,
    });
  }

  // Matching the old hash stops two concurrent changes from both succeeding.
  async replacePassword(id: string, currentHash: string, newHash: string) {
    const { count } = await this.prisma.user.updateMany({
      where: { id, passwordHash: currentHash },
      data: { passwordHash: newHash },
    });
    return count > 0;
  }

  // The status filter keeps this from overwriting a concurrent suspension.
  async deactivate(id: string) {
    await this.prisma.user.updateMany({
      where: { id, status: 'ACTIVE' },
      data: { status: 'INACTIVE' },
    });
  }

  // The status change and its audit record commit or fail together.
  async changeStatus(change: {
    adminId: string;
    targetUserId: string;
    reason: string;
    action: ModerationActionType;
    from: UserStatus;
    to: UserStatus;
  }) {
    const { from, to, ...record } = change;
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: record.targetUserId, role: 'USER', status: from },
        data: { status: to },
      });
      if (count === 0) {
        return false;
      }
      await tx.moderationAction.create({ data: record });
      return true;
    });
  }

  async createUser(
    data: Pick<
      Prisma.UserCreateInput,
      'email' | 'passwordHash' | 'firstName' | 'lastName'
    >,
  ) {
    return this.prisma.user.create({ data });
  }
}
