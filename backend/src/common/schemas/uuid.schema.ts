import { z } from 'zod';

export const uuidParamSchema = z
  .string()
  .uuid('Invalid identifier format');
