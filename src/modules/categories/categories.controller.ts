import type { Request, Response } from 'express';

import * as categoryService from './categories.service';

export async function getTree(_req: Request, res: Response) {
  res.json({ data: await categoryService.getTree() });
}
