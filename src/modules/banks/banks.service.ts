// Danh sách ngân hàng (kèm logo) cho ô chọn ngân hàng khi đăng ký shop và đổi tài khoản nhận tiền.
// Nguồn: API công khai của VietQR. Có bộ nhớ tạm trong máy chủ; không lấy được thì dùng danh sách dự phòng (không có logo).

export interface Bank {
  code: string;
  short_name: string; // tên lưu vào CSDL và hiển thị ở các nơi khác (rút tiền, email...)
  name: string;
  logo: string | null;
}

const SOURCE_URL = 'https://api.vietqr.io/v2/banks';
const FETCH_TIMEOUT_MS = 5_000;
const CACHE_OK_MS = 24 * 60 * 60 * 1000;
const CACHE_FALLBACK_MS = 10 * 60 * 1000; // lỗi mạng: thử lại sau 10 phút

const FALLBACK_BANKS: Bank[] = [
  ['VCB', 'Vietcombank'], ['ICB', 'VietinBank'], ['BIDV', 'BIDV'], ['VBA', 'Agribank'], ['MB', 'MBBank'],
  ['TCB', 'Techcombank'], ['ACB', 'ACB'], ['VPB', 'VPBank'], ['TPB', 'TPBank'], ['STB', 'Sacombank'],
  ['HDB', 'HDBank'], ['VIB', 'VIB'], ['SHB', 'SHB'], ['OCB', 'OCB'], ['MSB', 'MSB'],
  ['SSB', 'SeABank'], ['LPB', 'LPBank'], ['EIB', 'Eximbank'], ['NAB', 'NamABank'], ['ABB', 'ABBANK'],
  ['BAB', 'BacABank'], ['BVB', 'BaoVietBank'], ['PVCB', 'PVcomBank'], ['VAB', 'VietABank'], ['SGICB', 'SaigonBank'],
  ['NCB', 'NCB'], ['KLB', 'KienLongBank'], ['VCCB', 'VietCapitalBank'], ['SCB', 'SCB'], ['PGB', 'PGBank'],
  ['GPB', 'GPBank'], ['CAKE', 'CAKE'], ['Ubank', 'Ubank'],
].map(([code, short_name]) => ({ code, short_name, name: short_name, logo: null }));

let cache: { banks: Bank[]; expires: number } | null = null;
let loading: Promise<Bank[]> | null = null;

// Đọc dữ liệu VietQR; chấp nhận cả tên trường shortName và short_name, bỏ ngân hàng không hỗ trợ chuyển khoản
function parse(json: unknown): Bank[] {
  const rows = (json as { data?: unknown })?.data;
  if (!Array.isArray(rows)) return [];
  const banks: Bank[] = [];
  for (const r of rows as Record<string, unknown>[]) {
    const short = String(r.shortName ?? r.short_name ?? '').trim();
    if (!short || r.transferSupported === 0) continue;
    const logo = typeof r.logo === 'string' && /^https:\/\//.test(r.logo) ? r.logo : null;
    banks.push({ code: String(r.code ?? short), short_name: short, name: String(r.name ?? short).trim(), logo });
  }
  return banks;
}

async function load(): Promise<Bank[]> {
  try {
    const res = await fetch(SOURCE_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`VietQR trả về ${res.status}`);
    const banks = parse(await res.json());
    if (banks.length === 0) throw new Error('VietQR trả về danh sách rỗng');
    cache = { banks, expires: Date.now() + CACHE_OK_MS };
  } catch (err) {
    console.error('Không lấy được danh sách ngân hàng, dùng danh sách dự phòng:', (err as Error).message);
    cache = { banks: cache?.banks ?? FALLBACK_BANKS, expires: Date.now() + CACHE_FALLBACK_MS };
  }
  return cache.banks;
}

export async function listBanks(): Promise<Bank[]> {
  if (cache && cache.expires > Date.now()) return cache.banks;
  loading ??= load().finally(() => { loading = null; }); // nhiều request cùng lúc chỉ gọi nguồn một lần
  return loading;
}

export const __test = { parse, reset: () => { cache = null; loading = null; } };
