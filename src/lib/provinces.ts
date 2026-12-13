// Danh sách tỉnh, thành phố trực thuộc trung ương (34 đơn vị từ 2025). Shop chọn một tỉnh/thành khi đăng ký,
// khách lọc sản phẩm theo tỉnh/thành của shop.
export const PROVINCES = [
  'Hà Nội', 'TP. Huế', 'Lai Châu', 'Điện Biên', 'Sơn La', 'Lạng Sơn', 'Quảng Ninh', 'Thanh Hóa', 'Nghệ An', 'Hà Tĩnh',
  'Cao Bằng', 'Tuyên Quang', 'Lào Cai', 'Thái Nguyên', 'Phú Thọ', 'Bắc Ninh', 'Hưng Yên', 'TP. Hải Phòng', 'Ninh Bình',
  'Quảng Trị', 'TP. Đà Nẵng', 'Quảng Ngãi', 'Gia Lai', 'Khánh Hòa', 'Lâm Đồng', 'Đắk Lắk', 'TP. Hồ Chí Minh', 'Đồng Nai',
  'Tây Ninh', 'TP. Cần Thơ', 'Vĩnh Long', 'Đồng Tháp', 'Cà Mau', 'An Giang',
] as const;

export type Province = (typeof PROVINCES)[number];

// Bỏ dấu, chữ thường, bỏ "TP." / "Thành phố" / "Tỉnh": để so khớp địa chỉ nhập tự do
const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
    .replace(/\b(tp\.?|thanh pho|tinh)\s*/g, '').trim();

/** Đoán tỉnh/thành từ phần cuối của địa chỉ (dùng cho dữ liệu mẫu và điền bù dữ liệu cũ). Không đoán được thì trả null. */
export function guessProvince(address: string): Province | null {
  const text = norm(address);
  const aliases: Record<string, Province> = { 'ho chi minh': 'TP. Hồ Chí Minh', 'sai gon': 'TP. Hồ Chí Minh', 'hcm': 'TP. Hồ Chí Minh' };
  for (const [alias, p] of Object.entries(aliases)) if (text.endsWith(alias)) return p;
  const found = PROVINCES.filter((p) => text.endsWith(norm(p)));
  return found[0] ?? null;
}
