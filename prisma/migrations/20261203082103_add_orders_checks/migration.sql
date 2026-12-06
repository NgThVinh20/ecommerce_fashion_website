-- Ràng buộc CHECK cho các bảng đặt hàng (Prisma không tự sinh)
ALTER TABLE "orders" ADD CONSTRAINT "orders_amounts_check"
  CHECK ("items_total" >= 0 AND "shipping_fee_total" >= 0 AND "discount_total" >= 0 AND "grand_total" >= 0);
ALTER TABLE "sub_orders" ADD CONSTRAINT "sub_orders_amounts_check"
  CHECK ("items_total" >= 0 AND "shipping_fee" >= 0 AND "shop_discount" >= 0 AND "commission_amount" >= 0 AND "seller_amount" >= 0);
ALTER TABLE "sub_order_items" ADD CONSTRAINT "sub_order_items_quantity_check" CHECK ("quantity" > 0);
ALTER TABLE "sub_order_items" ADD CONSTRAINT "sub_order_items_unit_price_check" CHECK ("unit_price" > 0);
ALTER TABLE "sub_order_items" ADD CONSTRAINT "sub_order_items_commission_rate_check" CHECK ("commission_rate" >= 0 AND "commission_rate" <= 100);