import { z } from 'zod';

// GET /shops/:slug (trang shop công khai)
export const slugParamSchema = z.object({
  slug: z.string().min(1).max(120),
});
