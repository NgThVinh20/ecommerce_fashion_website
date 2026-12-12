import type { Request, Response } from 'express';
import { shopSlugParamSchema } from '../products/products.schema';
import {
  createVoucherSchema, listVouchersQuerySchema, updateVoucherSchema, voucherIdParamSchema,
} from './vouchers.schema';
import * as voucherService from './vouchers.service';
import type { VoucherOwner } from './vouchers.service';

// ---------------- Quản lý (người bán / admin) ----------------

// Chủ sở hữu voucher lấy từ phiên đăng nhập, không nhận từ client
type OwnerOf = (req: Request) => VoucherOwner;
export const shopOwner: OwnerOf = (req) => ({ scope: 'SHOP', id_shop: req.shop!.id_shop }); // req.shop do requireActiveShop gắn
export const platformOwner: OwnerOf = () => ({ scope: 'PLATFORM' });

// Cùng một bộ xử lý cho /seller/vouchers và /admin/vouchers, khác nhau ở chủ sở hữu
export function manageHandlers(ownerOf: OwnerOf) {
  return {
    async list(req: Request, res: Response) {
      const query = listVouchersQuerySchema.parse(req.query);
      const { items, meta } = await voucherService.list(ownerOf(req), query);
      res.json({ data: items, meta });
    },

    async getDetail(req: Request, res: Response) {
      const { id } = voucherIdParamSchema.parse(req.params);
      res.json({ data: await voucherService.getDetail(ownerOf(req), id) });
    },

    async create(req: Request, res: Response) {
      const input = createVoucherSchema.parse(req.body);
      res.status(201).json({ data: await voucherService.create(ownerOf(req), input) });
    },

    async update(req: Request, res: Response) {
      const { id } = voucherIdParamSchema.parse(req.params);
      const input = updateVoucherSchema.parse(req.body);
      res.json({ data: await voucherService.update(ownerOf(req), id, input) });
    },

    async end(req: Request, res: Response) {
      const { id } = voucherIdParamSchema.parse(req.params);
      res.json({ data: await voucherService.end(ownerOf(req), id) });
    },

    async remove(req: Request, res: Response) {
      const { id } = voucherIdParamSchema.parse(req.params);
      await voucherService.remove(ownerOf(req), id);
      res.status(204).end();
    },
  };
}

// ---------------- Công khai ----------------

export async function listPlatform(req: Request, res: Response) {
  res.json({ data: await voucherService.listPlatform(req.user?.sub) });
}

export async function listByShop(req: Request, res: Response) {
  const { slug } = shopSlugParamSchema.parse(req.params);
  res.json({ data: await voucherService.listByShop(slug, req.user?.sub) });
}
