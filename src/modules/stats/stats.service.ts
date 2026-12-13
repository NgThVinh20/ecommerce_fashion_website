// Thống kê cho biểu đồ. Ngày tính theo giờ Việt Nam (GMT+7). Các chuỗi theo thời gian luôn đủ mọi ngày/tuần trong khoảng
// (ngày không có đơn trả 0) để biểu đồ không bị đứt.
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import type { StatsQuery } from './stats.schema';

const TZ = 'Asia/Ho_Chi_Minh';
const DAY = 86400_000;

// Ngày hiện tại ở Việt Nam, dạng yyyy-mm-dd
const vnToday = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const addDays = (ymd: string, n: number) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
// Thứ Hai của tuần chứa ngày này
const mondayOf = (ymd: string) => {
  const dow = new Date(ymd + 'T00:00:00Z').getUTCDay(); // 0 = Chủ nhật
  return addDays(ymd, -((dow + 6) % 7));
};

function rangeOf(q: StatsQuery) {
  const to = vnToday();
  const from = addDays(to, -(q.days - 1));
  const unit = q.group === 'week' ? 'week' : 'day';
  // Nhãn của mỗi cột: từng ngày, hoặc thứ Hai đầu mỗi tuần
  const labels: string[] = [];
  if (unit === 'day') for (let d = from; d <= to; d = addDays(d, 1)) labels.push(d);
  else for (let d = mondayOf(from); d <= to; d = addDays(d, 7)) labels.push(d);
  return { from, to, unit, labels, trunc: Prisma.raw(`'${unit}'`) };
}

type Range = ReturnType<typeof rangeOf>;

// Điều kiện thời gian [từ 0h ngày from, đến hiện tại] theo giờ Việt Nam
const since = (r: Range) => Prisma.sql`(${r.from}::date)::timestamp AT TIME ZONE ${TZ}`;
const bucket = (r: Range, col: Prisma.Sql) => Prisma.sql`to_char(date_trunc(${r.trunc}, ${col} AT TIME ZONE ${TZ}), 'YYYY-MM-DD')`;

// Điền các cột thiếu bằng 0
function fill<T extends Record<string, number>>(labels: string[], rows: ({ d: string } & T)[], zero: T) {
  const map = new Map(rows.map((r) => [r.d, r]));
  return labels.map((date) => ({ date, ...zero, ...(map.get(date) ?? {}) })).map(({ d: _d, ...rest }: any) => rest) as ({ date: string } & T)[];
}

const STATUSES = ['PENDING_PAYMENT', 'PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED'] as const;

async function statusBreakdown(r: Range, id_shop?: number) {
  const rows = await prisma.$queryRaw<{ status: string; count: number }[]>`
    SELECT status::text AS status, COUNT(*)::int AS count FROM sub_orders
    WHERE created_at >= ${since(r)} ${id_shop ? Prisma.sql`AND id_shop = ${id_shop}` : Prisma.empty}
    GROUP BY status`;
  const map = new Map(rows.map((x) => [x.status, x.count]));
  return STATUSES.map((status) => ({ status, count: map.get(status) ?? 0 }));
}

/** Thống kê của một shop: doanh thu thực nhận theo ngày/tuần, đơn theo trạng thái, sản phẩm bán chạy. */
export async function sellerStats(id_shop: number, q: StatsQuery) {
  const r = rangeOf(q);
  const [series, status_breakdown, top, totals] = await Promise.all([
    prisma.$queryRaw<{ d: string; revenue: number; gross: number; orders: number }[]>`
      SELECT ${bucket(r, Prisma.sql`completed_at`)} AS d, SUM(seller_amount)::float8 AS revenue, SUM(items_total)::float8 AS gross, COUNT(*)::int AS orders
      FROM sub_orders WHERE id_shop = ${id_shop} AND status = 'COMPLETED' AND completed_at >= ${since(r)}
      GROUP BY 1`,
    statusBreakdown(r, id_shop),
    // Bán chạy: đếm các món của đơn không bị hủy / hoàn về
    prisma.$queryRaw<{ id_product: number; product_name: string; image_url: string | null; quantity: number; revenue: number }[]>`
      SELECT i.id_product, MAX(i.product_name) AS product_name, MAX(i.image_url) AS image_url,
             SUM(i.quantity)::int AS quantity, SUM(i.line_total)::float8 AS revenue
      FROM sub_order_items i JOIN sub_orders s ON s.id_sub_order = i.id_sub_order
      WHERE s.id_shop = ${id_shop} AND s.created_at >= ${since(r)} AND s.status IN ('PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERED', 'COMPLETED')
      GROUP BY i.id_product ORDER BY quantity DESC, revenue DESC LIMIT 5`,
    prisma.$queryRaw<{ revenue: number | null; gross: number | null; completed: number; total: number }[]>`
      SELECT COALESCE(SUM(seller_amount) FILTER (WHERE status = 'COMPLETED' AND completed_at >= ${since(r)}), 0)::float8 AS revenue,
             COALESCE(SUM(items_total) FILTER (WHERE status = 'COMPLETED' AND completed_at >= ${since(r)}), 0)::float8 AS gross,
             COUNT(*) FILTER (WHERE status = 'COMPLETED' AND completed_at >= ${since(r)})::int AS completed,
             COUNT(*) FILTER (WHERE created_at >= ${since(r)})::int AS total
      FROM sub_orders WHERE id_shop = ${id_shop}`,
  ]);
  const t = totals[0];
  return {
    range: { from: r.from, to: r.to, days: q.days, group: q.group },
    totals: { revenue: t.revenue ?? 0, gross: t.gross ?? 0, orders_completed: t.completed, orders_total: t.total },
    revenue_series: fill(r.labels, series, { revenue: 0, gross: 0, orders: 0 }),
    status_breakdown,
    top_products: top,
  };
}

/** Thống kê toàn sàn cho admin. */
export async function adminStats(q: StatsQuery) {
  const r = rangeOf(q);
  // Shop mới luôn gom theo tuần (đề bài: shop mới đăng ký theo tuần), trong cùng khoảng ngày
  const weekly = rangeOf({ ...q, group: 'week' });
  const [revenue, orders, shops, status_breakdown, totals] = await Promise.all([
    prisma.$queryRaw<{ d: string; gmv: number; commission: number; completed: number }[]>`
      SELECT ${bucket(r, Prisma.sql`completed_at`)} AS d, SUM(items_total)::float8 AS gmv, SUM(commission_amount)::float8 AS commission, COUNT(*)::int AS completed
      FROM sub_orders WHERE status = 'COMPLETED' AND completed_at >= ${since(r)} GROUP BY 1`,
    prisma.$queryRaw<{ d: string; orders: number }[]>`
      SELECT ${bucket(r, Prisma.sql`created_at`)} AS d, COUNT(*)::int AS orders FROM orders WHERE created_at >= ${since(r)} GROUP BY 1`,
    prisma.$queryRaw<{ d: string; shops: number }[]>`
      SELECT ${bucket(weekly, Prisma.sql`created_at`)} AS d, COUNT(*)::int AS shops FROM shops WHERE created_at >= ${since(weekly)} GROUP BY 1`,
    statusBreakdown(r),
    prisma.$queryRaw<{ gmv: number; commission: number; completed: number; orders: number; new_shops: number; pending_shops: number; active_shops: number }[]>`
      SELECT
        (SELECT COALESCE(SUM(items_total), 0)::float8 FROM sub_orders WHERE status = 'COMPLETED' AND completed_at >= ${since(r)}) AS gmv,
        (SELECT COALESCE(SUM(commission_amount), 0)::float8 FROM sub_orders WHERE status = 'COMPLETED' AND completed_at >= ${since(r)}) AS commission,
        (SELECT COUNT(*)::int FROM sub_orders WHERE status = 'COMPLETED' AND completed_at >= ${since(r)}) AS completed,
        (SELECT COUNT(*)::int FROM orders WHERE created_at >= ${since(r)}) AS orders,
        (SELECT COUNT(*)::int FROM shops WHERE created_at >= ${since(r)}) AS new_shops,
        (SELECT COUNT(*)::int FROM shops WHERE status = 'PENDING') AS pending_shops,
        (SELECT COUNT(*)::int FROM shops WHERE status = 'ACTIVE') AS active_shops`,
  ]);
  return {
    range: { from: r.from, to: r.to, days: q.days, group: q.group },
    totals: totals[0],
    revenue_series: fill(r.labels, revenue, { gmv: 0, commission: 0, completed: 0 }),
    orders_series: fill(r.labels, orders, { orders: 0 }),
    shops_series: fill(weekly.labels, shops, { shops: 0 }),
    status_breakdown,
  };
}
