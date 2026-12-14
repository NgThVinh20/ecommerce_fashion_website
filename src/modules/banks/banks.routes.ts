import { Router } from 'express';
import { listBanks } from './banks.service';

// GET /banks: danh sách ngân hàng cho ô chọn (công khai)
export const bankRoutes = Router();
bankRoutes.get('/', async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.json({ data: await listBanks() });
});
