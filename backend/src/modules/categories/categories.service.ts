import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { STARTER_CATEGORIES } from '../../common/constants/starter-categories';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../lib/prisma/prisma.service';
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from './dto/categories.schemas';

export interface CategoryDto {
  id: string;
  name: string;
  color: string;
}

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<CategoryDto[]> {
    return this.prisma.category.findMany({
      where: { userId },
      select: { id: true, name: true, color: true },
      orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
    });
  }

  async create(
    userId: string,
    input: CreateCategoryInput,
  ): Promise<CategoryDto> {
    try {
      const existingCount = input.color
        ? 0
        : await this.prisma.category.count({ where: { userId } });
      const color =
        input.color ??
        STARTER_CATEGORIES[existingCount % STARTER_CATEGORIES.length].color;

      return await this.prisma.category.create({
        data: {
          userId,
          name: input.name,
          color: color.toUpperCase(),
        },
        select: { id: true, name: true, color: true },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'CATEGORY_EXISTS',
          message: 'A category with that name already exists.',
        });
      }
      throw error;
    }
  }

  async update(
    userId: string,
    id: string,
    input: UpdateCategoryInput,
  ): Promise<CategoryDto> {
    const existing = await this.prisma.category.findFirst({
      where: { id, userId },
      select: { id: true, name: true, color: true },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Category not found.',
      });
    }

    if (input.name === undefined && input.color === undefined) {
      return existing;
    }

    try {
      return await this.prisma.category.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.color !== undefined
            ? { color: input.color.toUpperCase() }
            : {}),
        },
        select: { id: true, name: true, color: true },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'CATEGORY_EXISTS',
          message: 'A category with that name already exists.',
        });
      }
      throw error;
    }
  }

  async remove(
    userId: string,
    id: string,
  ): Promise<{ id: string; deleted: true }> {
    const existing = await this.prisma.category.findFirst({
      where: { id, userId },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Category not found.',
      });
    }

    await this.prisma.category.delete({ where: { id: existing.id } });
    return { id: existing.id, deleted: true };
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
