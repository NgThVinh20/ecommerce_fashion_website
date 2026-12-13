// Dữ liệu mẫu để demo: 10 shop, mỗi shop 10 sản phẩm.
// Ảnh lấy từ Unsplash (miễn phí, dùng thương mại được theo Unsplash License), script tải lên Cloudinary khi chạy.

/** Ảnh Unsplash: chỉ ghi phần id sau "photo-" */
const U = (id: string) => `photo-${id}`;

/** Loại mặt hàng (cấp cuối) dùng cho dữ liệu mẫu: [nhóm cấp 1, loại cấp 2] */
export const CATEGORIES = {
  VAY: ['Thời trang nữ', 'Váy đầm'],
  AO_NU: ['Thời trang nữ', 'Áo nữ'],
  QUAN_NU: ['Thời trang nữ', 'Quần nữ'],
  KHOAC_NU: ['Thời trang nữ', 'Áo khoác nữ'],
  AO_THUN: ['Thời trang nam', 'Áo thun nam'],
  SO_MI: ['Thời trang nam', 'Áo sơ mi nam'],
  QUAN_NAM: ['Thời trang nam', 'Quần nam'],
  KHOAC_NAM: ['Thời trang nam', 'Áo khoác nam'],
  HOODIE: ['Thời trang nam', 'Áo nỉ, hoodie'],
  TUI: ['Phụ kiện', 'Túi xách'],
  // Loại thêm để trang chủ đầy đặn: mỗi loại chỉ gồm các sản phẩm hợp loại đó (xem moves bên dưới)
  DA_HOI: ['Thời trang nữ', 'Đầm dạ hội & dự tiệc'],
  LEN_NU: ['Thời trang nữ', 'Áo len & cardigan'],
  VEST: ['Thời trang nam', 'Vest & blazer'],
  KHOAC_DA: ['Thời trang nam', 'Áo khoác da'],
  TT_GIAY: ['Đồ thể thao', 'Giày thể thao'],
  TT_KHOAC: ['Đồ thể thao', 'Áo khoác thể thao'],
  DO_NGU: ['Đồ ngủ & đồ lót', 'Đồ ngủ'],
  SNEAKER: ['Giày dép', 'Giày sneaker'],
  GIAY_DA: ['Giày dép', 'Giày da & boot'],
} as const;
export type CategoryKey = keyof typeof CATEGORIES;

const S_CLOTHES = ['S', 'M', 'L', 'XL'];
const S_JEANS = ['28', '29', '30', '31', '32'];
const S_SHOES = ['38', '39', '40', '41', '42', '43'];
const S_ONE = ['Một cỡ'];

export type DemoProduct = {
  name: string;
  category: CategoryKey;
  price: number; // giá cỡ nhỏ nhất; cỡ lớn nhất +20.000₫ (quần áo)
  colors: string[];
  sizes: string[];
  images: string[]; // id ảnh Unsplash
  material: string;
  style: string;
  shopCategory?: number; // chỉ số trong shopCategories của shop
};

export type DemoShop = {
  key: string; // dùng cho email người bán: seller-<key>@fmtlu.test
  owner: string;
  shop_name: string;
  description: string;
  address: string;
  phone: string;
  tax_code: string;
  bank: [string, string, string]; // ngân hàng, số tài khoản, tên chủ tài khoản
  logo: string;
  cover: string;
  shopCategories: string[];
  vouchers: { code: string; name: string; type: 'FIXED' | 'PERCENT'; value: number; max?: number; min: number; limit: number }[];
  products: DemoProduct[];
};

export const SHOPS: DemoShop[] = [
  {
    key: 'hamoc', owner: 'Nguyễn Thu Hà', shop_name: 'Linen Hạ Mộc',
    description: 'Thiết kế tối giản từ linen và cotton tự nhiên, phom rộng thoáng mát cho ngày hè.',
    address: '18 Phố Huế, Hai Bà Trưng, Hà Nội', phone: '0912000101', tax_code: '0109000101',
    bank: ['Vietcombank', '0011000101', 'NGUYEN THU HA'],
    logo: U('1434389677669-e08b4cac3105'), cover: U('1603400521630-9f2de124b33b'),
    shopCategories: ['Bộ sưu tập Linen', 'Đồ đi làm'],
    vouchers: [
      { code: 'HAMOC30K', name: 'Hạ Mộc giảm 30k', type: 'FIXED', value: 30000, min: 300000, limit: 100 },
      { code: 'HAMOC10', name: 'Hạ Mộc giảm 10%', type: 'PERCENT', value: 10, max: 80000, min: 500000, limit: 50 },
    ],
    products: [
      { name: 'Đầm linen dáng suông cổ vuông', category: 'VAY', price: 690000, colors: ['Be', 'Trắng'], sizes: S_CLOTHES, images: [U('1766365350371-655edd36e7b8'), U('1766365350485-72904d0529a7')], material: 'Linen', style: 'Suông', shopCategory: 0 },
      { name: 'Áo sơ mi linen tay lỡ', category: 'AO_NU', price: 420000, colors: ['Trắng', 'Xanh nhạt'], sizes: S_CLOTHES, images: [U('1608234807905-4466023792f5'), U('1595828204607-0d09afb58a71')], material: 'Linen', style: 'Rộng', shopCategory: 0 },
      { name: 'Quần ống suông xếp ly linen', category: 'QUAN_NU', price: 480000, colors: ['Be', 'Đen'], sizes: S_CLOTHES, images: [U('1767631338127-8cd80ee2f9df')], material: 'Linen', style: 'Ống suông', shopCategory: 1 },
      { name: 'Đầm maxi linen hai dây', category: 'VAY', price: 750000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1766365350485-72904d0529a7'), U('1778534017687-3b5424c5dc1b')], material: 'Linen', style: 'Maxi', shopCategory: 0 },
      { name: 'Áo blouse cotton cổ tròn', category: 'AO_NU', price: 390000, colors: ['Trắng', 'Kem'], sizes: S_CLOTHES, images: [U('1770294758906-c8762abb2c8b')], material: 'Cotton', style: 'Suông', shopCategory: 1 },
      { name: 'Áo sơ mi trắng công sở', category: 'AO_NU', price: 450000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1612889002991-fbfaf775d231'), U('1604994183234-a311cba28474')], material: 'Cotton lụa', style: 'Ôm nhẹ', shopCategory: 1 },
      { name: 'Áo khoác poncho len móc', category: 'LEN_NU', price: 620000, colors: ['Be'], sizes: S_ONE, images: [U('1434389677669-e08b4cac3105')], material: 'Len móc', style: 'Poncho' },
      { name: 'Đầm trắng dáng xòe đi biển', category: 'VAY', price: 680000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1786365424894-dabf4eb0d5e4')], material: 'Voan', style: 'Xòe', shopCategory: 0 },
      { name: 'Set cardigan len và quần jeans', category: 'LEN_NU', price: 820000, colors: ['Xám'], sizes: S_CLOTHES, images: [U('1516762689617-e1cffcef479d')], material: 'Len', style: 'Dáng lửng' },
      { name: 'Áo sơ mi kẻ sọc dài tay', category: 'AO_NU', price: 410000, colors: ['Trắng sọc đen'], sizes: S_CLOTHES, images: [U('1584030373081-f37b7bb4fa8e')], material: 'Cotton', style: 'Rộng', shopCategory: 1 },
    ],
  },
  {
    key: 'luahathanh', owner: 'Trần Minh Thư', shop_name: 'Lụa Hà Thành',
    description: 'Áo lụa, đồ ngủ satin và váy dự tiệc, chất vải mềm, may tỉ mỉ.',
    address: '25 Hàng Gai, Hoàn Kiếm, Hà Nội', phone: '0912000102', tax_code: '0109000102',
    bank: ['Techcombank', '1903000102', 'TRAN MINH THU'],
    logo: U('1766056278948-dbb10f6d82bf'), cover: U('1612423284934-2850a4ea6b0f'),
    shopCategories: ['Đồ ngủ lụa', 'Váy dự tiệc'],
    vouchers: [
      { code: 'LUAHT50K', name: 'Lụa Hà Thành giảm 50k', type: 'FIXED', value: 50000, min: 600000, limit: 60 },
      { code: 'LUAHT10', name: 'Lụa Hà Thành giảm 10%', type: 'PERCENT', value: 10, max: 60000, min: 500000, limit: 80 },
    ],
    products: [
      { name: 'Bộ đồ ngủ lụa satin hồng phấn', category: 'DO_NGU', price: 560000, colors: ['Hồng phấn'], sizes: S_CLOTHES, images: [U('1766056278948-dbb10f6d82bf')], material: 'Lụa satin', style: 'Bộ pijama', shopCategory: 0 },
      { name: 'Bộ pijama satin dài tay', category: 'DO_NGU', price: 590000, colors: ['Kem', 'Hồng'], sizes: S_CLOTHES, images: [U('1770294758967-6ed2b93ce42c')], material: 'Satin', style: 'Bộ pijama', shopCategory: 0 },
      { name: 'Áo lụa đỏ cổ tròn', category: 'AO_NU', price: 480000, colors: ['Đỏ'], sizes: S_CLOTHES, images: [U('1761117228880-df2425bd70da')], material: 'Lụa', style: 'Suông' },
      { name: 'Áo blouse hoa nhí tay dài', category: 'AO_NU', price: 430000, colors: ['Trắng hoa'], sizes: S_CLOTHES, images: [U('1564257631407-4deb1f99d992')], material: 'Voan lụa', style: 'Suông' },
      { name: 'Áo sơ mi hoa đỏ tay ngắn', category: 'AO_NU', price: 390000, colors: ['Đỏ hoa'], sizes: S_CLOTHES, images: [U('1579634248246-548d1a6658d3')], material: 'Lụa', style: 'Rộng' },
      { name: 'Đầm ren đính kết vàng', category: 'DA_HOI', price: 1450000, colors: ['Be'], sizes: S_CLOTHES, images: [U('1623609163859-ca93c959b98a')], material: 'Ren', style: 'Ôm', shopCategory: 1 },
      { name: 'Đầm dạ hội đỏ tay dài', category: 'DA_HOI', price: 1290000, colors: ['Đỏ'], sizes: S_CLOTHES, images: [U('1612336307429-8a898d10e223'), U('1733322991133-2de13aa12c57')], material: 'Lụa', style: 'Dáng dài', shopCategory: 1 },
      { name: 'Đầm hai dây đen dự tiệc', category: 'DA_HOI', price: 990000, colors: ['Đen'], sizes: S_CLOTHES, images: [U('1603122630570-7fd434d470d0'), U('1618932260643-eee4a2f652a6')], material: 'Satin', style: 'Ôm', shopCategory: 1 },
      { name: 'Đầm cam dáng dài sải bước', category: 'DA_HOI', price: 1150000, colors: ['Cam'], sizes: S_CLOTHES, images: [U('1733324961705-97bd6cd7f4ba')], material: 'Lụa', style: 'Dáng dài', shopCategory: 1 },
      { name: 'Áo chấm bi tay bồng', category: 'AO_NU', price: 420000, colors: ['Đen chấm trắng'], sizes: S_CLOTHES, images: [U('1780308968887-a916a27bdd56')], material: 'Voan', style: 'Tay bồng' },
    ],
  },
  {
    key: 'damxinh', owner: 'Lê Ngọc Ánh', shop_name: 'Đầm Xinh Studio',
    description: 'Váy đầm dạo phố, đi biển, đi tiệc. Cập nhật mẫu mới mỗi tuần.',
    address: '112 Nguyễn Trãi, Quận 1, TP. Hồ Chí Minh', phone: '0912000103', tax_code: '0309000103',
    bank: ['MB Bank', '0912000103', 'LE NGOC ANH'],
    logo: U('1773394343278-21f63954867e'), cover: U('1495121605193-b116b5b9c5fe'),
    shopCategories: ['Đầm dạo phố', 'Đầm đi biển'],
    vouchers: [
      { code: 'DAMXINH20K', name: 'Đầm Xinh giảm 20k', type: 'FIXED', value: 20000, min: 250000, limit: 200 },
      { code: 'DAMXINH15', name: 'Đầm Xinh giảm 15%', type: 'PERCENT', value: 15, max: 100000, min: 700000, limit: 40 },
    ],
    products: [
      { name: 'Đầm hồng dáng xòe dạo phố', category: 'VAY', price: 520000, colors: ['Hồng'], sizes: S_CLOTHES, images: [U('1773394343278-21f63954867e')], material: 'Thô', style: 'Xòe', shopCategory: 0 },
      { name: 'Đầm hoa nhí cổ vuông', category: 'VAY', price: 480000, colors: ['Hoa xanh', 'Hoa đỏ'], sizes: S_CLOTHES, images: [U('1583316174775-bd6dc0e9f298')], material: 'Voan', style: 'Xòe', shopCategory: 0 },
      { name: 'Đầm đỏ sát nách dáng suông', category: 'VAY', price: 450000, colors: ['Đỏ'], sizes: S_CLOTHES, images: [U('1595777457583-95e059d581b8')], material: 'Thun gân', style: 'Suông', shopCategory: 0 },
      { name: 'Đầm hai dây đen dáng ôm', category: 'VAY', price: 520000, colors: ['Đen'], sizes: S_CLOTHES, images: [U('1618932260643-eee4a2f652a6')], material: 'Da PU', style: 'Ôm', shopCategory: 0 },
      { name: 'Đầm trắng đi biển cánh tiên', category: 'VAY', price: 560000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1766365350371-655edd36e7b8'), U('1766365350485-72904d0529a7')], material: 'Voan', style: 'Xòe', shopCategory: 1 },
      { name: 'Đầm maxi trắng đồng hoa', category: 'VAY', price: 620000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1778534017687-3b5424c5dc1b')], material: 'Cotton', style: 'Maxi', shopCategory: 1 },
      { name: 'Đầm voan bay trắng', category: 'VAY', price: 590000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1786365424894-dabf4eb0d5e4')], material: 'Voan', style: 'Xòe', shopCategory: 1 },
      { name: 'Đầm catwalk họa tiết', category: 'DA_HOI', price: 890000, colors: ['Nhiều màu'], sizes: S_CLOTHES, images: [U('1554882195-8cf792f9a571')], material: 'Lụa', style: 'Dáng dài' },
      { name: 'Đầm dạ hội đỏ thảm đỏ', category: 'DA_HOI', price: 1350000, colors: ['Đỏ'], sizes: S_CLOTHES, images: [U('1733322991133-2de13aa12c57')], material: 'Lụa', style: 'Dáng dài' },
      { name: 'Áo croptop trắng sát nách', category: 'AO_NU', price: 210000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1770294758906-c8762abb2c8b')], material: 'Thun', style: 'Croptop' },
    ],
  },
  {
    key: 'phobasic', owner: 'Phạm Quốc Bảo', shop_name: 'Phố Basic',
    description: 'Áo thun, polo trơn cơ bản, giá dễ chịu, dễ phối mọi phong cách.',
    address: '56 Chùa Bộc, Đống Đa, Hà Nội', phone: '0912000104', tax_code: '0109000104',
    bank: ['VietinBank', '1010000104', 'PHAM QUOC BAO'],
    logo: U('1562157873-818bc0726f68'), cover: U('1532453288672-3a27e9be9efd'),
    shopCategories: ['Áo thun trơn', 'Áo dài tay'],
    vouchers: [
      { code: 'PHOBASIC15K', name: 'Phố Basic giảm 15k', type: 'FIXED', value: 15000, min: 200000, limit: 300 },
      { code: 'PHOBASIC10', name: 'Phố Basic giảm 10%', type: 'PERCENT', value: 10, max: 40000, min: 300000, limit: 100 },
    ],
    products: [
      { name: 'Áo thun cotton trắng cổ tròn', category: 'AO_THUN', price: 159000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1581655353564-df123a1eb820'), U('1521572163474-6864f9cf17ab')], material: 'Cotton 100%', style: 'Regular', shopCategory: 0 },
      { name: 'Áo thun đen basic', category: 'AO_THUN', price: 159000, colors: ['Đen'], sizes: S_CLOTHES, images: [U('1583743814966-8936f5b7be1a'), U('1618453292459-53424b66bb6a')], material: 'Cotton 100%', style: 'Regular', shopCategory: 0 },
      { name: 'Áo thun cotton organic hai màu', category: 'AO_THUN', price: 199000, colors: ['Đen', 'Xanh bạc hà'], sizes: S_CLOTHES, images: [U('1759572095384-1a7e646d0d4f'), U('1759572095317-3a96f9a98e2b')], material: 'Cotton organic', style: 'Regular', shopCategory: 0 },
      { name: 'Áo thun trắng form rộng', category: 'AO_THUN', price: 179000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1782822940008-1d8ae6b49ea6')], material: 'Cotton', style: 'Oversize', shopCategory: 0 },
      { name: 'Áo thun trơn treo móc gỗ', category: 'AO_THUN', price: 149000, colors: ['Trắng', 'Kem'], sizes: S_CLOTHES, images: [U('1778671394516-8270eac13c42')], material: 'Cotton', style: 'Regular', shopCategory: 0 },
      { name: 'Áo thun đen cổ tròn dày dặn', category: 'AO_THUN', price: 189000, colors: ['Đen'], sizes: S_CLOTHES, images: [U('1618354691373-d851c5c3a990')], material: 'Cotton 250gsm', style: 'Regular', shopCategory: 0 },
      { name: 'Áo thun dài tay trắng', category: 'AO_THUN', price: 219000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1620799140408-edc6dcb6d633')], material: 'Cotton', style: 'Regular', shopCategory: 1 },
      { name: 'Áo polo trắng nam', category: 'AO_THUN', price: 259000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1537261131936-3cdff36a1ac9')], material: 'Cá sấu cotton', style: 'Regular' },
      { name: 'Áo thun trắng phối quần đen', category: 'AO_THUN', price: 169000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1783715209389-b8749dcd6777'), U('1574180566232-aaad1b5b8450')], material: 'Cotton', style: 'Slim', shopCategory: 0 },
      { name: 'Combo 3 áo thun màu gấp sẵn', category: 'AO_THUN', price: 399000, colors: ['Nhiều màu'], sizes: S_CLOTHES, images: [U('1562157873-818bc0726f68')], material: 'Cotton', style: 'Regular' },
    ],
  },
  {
    key: 'denimgarage', owner: 'Hoàng Đức Long', shop_name: 'Denim Garage',
    description: 'Chuyên quần jeans, áo khoác denim nam nữ. Vải dày, wash màu bền.',
    address: '80 Lê Văn Sỹ, Phú Nhuận, TP. Hồ Chí Minh', phone: '0912000105', tax_code: '0309000105',
    bank: ['ACB', '2010000105', 'HOANG DUC LONG'],
    logo: U('1542272604-787c3835535d'), cover: U('1714729382668-7bc3bb261662'),
    shopCategories: ['Jeans nam', 'Jeans nữ', 'Áo khoác denim'],
    vouchers: [
      { code: 'DENIM40K', name: 'Denim Garage giảm 40k', type: 'FIXED', value: 40000, min: 400000, limit: 120 },
      { code: 'DENIM12', name: 'Denim Garage giảm 12%', type: 'PERCENT', value: 12, max: 80000, min: 600000, limit: 80 },
    ],
    products: [
      { name: 'Quần jeans xanh ống đứng', category: 'QUAN_NAM', price: 450000, colors: ['Xanh đậm'], sizes: S_JEANS, images: [U('1602293589930-45aad59ba3ab'), U('1714143136372-ddaf8b606da7')], material: 'Denim 14oz', style: 'Ống đứng', shopCategory: 0 },
      { name: 'Quần jeans wash nhạt', category: 'QUAN_NAM', price: 470000, colors: ['Xanh nhạt'], sizes: S_JEANS, images: [U('1777572551322-fc28510c25c9')], material: 'Denim', style: 'Slim', shopCategory: 0 },
      { name: 'Quần jeans rách gối', category: 'QUAN_NAM', price: 490000, colors: ['Xanh'], sizes: S_JEANS, images: [U('1787682912838-4d0edf47cfbe')], material: 'Denim co giãn', style: 'Slim', shopCategory: 0 },
      { name: 'Set 3 màu quần jeans', category: 'QUAN_NAM', price: 1190000, colors: ['Nhiều màu'], sizes: S_JEANS, images: [U('1542272604-787c3835535d')], material: 'Denim', style: 'Regular', shopCategory: 0 },
      { name: 'Quần jeans nữ ống rộng', category: 'QUAN_NU', price: 460000, colors: ['Xanh'], sizes: S_JEANS, images: [U('1598554747436-c9293d6a588f'), U('1773556663208-a03e86597258')], material: 'Denim', style: 'Ống rộng', shopCategory: 1 },
      { name: 'Quần jeans nữ cạp cao', category: 'QUAN_NU', price: 440000, colors: ['Xanh nhạt', 'Xanh đậm'], sizes: S_JEANS, images: [U('1604176354204-9268737828e4'), U('1637069585336-827b298fe84a')], material: 'Denim co giãn', style: 'Skinny', shopCategory: 1 },
      { name: 'Áo khoác denim xanh nút cài', category: 'KHOAC_NAM', price: 650000, colors: ['Xanh'], sizes: S_CLOTHES, images: [U('1611312449408-fcece27cdbb7')], material: 'Denim', style: 'Regular', shopCategory: 2 },
      { name: 'Áo khoác denim đen', category: 'KHOAC_NAM', price: 680000, colors: ['Đen'], sizes: S_CLOTHES, images: [U('1549237511-bbe6a0979d6a')], material: 'Denim', style: 'Regular', shopCategory: 2 },
      { name: 'Áo khoác jeans wash bạc', category: 'KHOAC_NAM', price: 690000, colors: ['Xanh bạc'], sizes: S_CLOTHES, images: [U('1555583743-991174c11425')], material: 'Denim', style: 'Oversize', shopCategory: 2 },
      { name: 'Quần jeans và thắt lưng da', category: 'QUAN_NAM', price: 590000, colors: ['Xanh'], sizes: S_JEANS, images: [U('1617178388553-a9d022974a5c')], material: 'Denim', style: 'Regular', shopCategory: 0 },
    ],
  },
  {
    key: 'gentleman', owner: 'Vũ Thành Nam', shop_name: 'Gentleman Corner',
    description: 'Sơ mi, vest, quần âu nam lịch lãm cho công sở và sự kiện.',
    address: '9 Tràng Tiền, Hoàn Kiếm, Hà Nội', phone: '0912000106', tax_code: '0109000106',
    bank: ['BIDV', '1200000106', 'VU THANH NAM'],
    logo: U('1618886614638-80e3c103d31a'), cover: U('1489987707025-afc232f7ea0f'),
    shopCategories: ['Sơ mi', 'Vest và quần âu'],
    vouchers: [
      { code: 'GENT100K', name: 'Gentleman giảm 100k', type: 'FIXED', value: 100000, min: 1500000, limit: 30 },
      { code: 'GENT10', name: 'Gentleman giảm 10%', type: 'PERCENT', value: 10, max: 150000, min: 1200000, limit: 40 },
    ],
    products: [
      { name: 'Bộ vest đen slim fit', category: 'VEST', price: 2490000, colors: ['Đen'], sizes: S_CLOTHES, images: [U('1618886614638-80e3c103d31a')], material: 'Wool pha', style: 'Slim fit', shopCategory: 1 },
      { name: 'Bộ vest xám công sở', category: 'VEST', price: 2290000, colors: ['Xám'], sizes: S_CLOTHES, images: [U('1667284152861-36e03571486a')], material: 'Wool pha', style: 'Regular', shopCategory: 1 },
      { name: 'Bộ vest kẻ caro', category: 'VEST', price: 2590000, colors: ['Caro nâu'], sizes: S_CLOTHES, images: [U('1772678595035-4ff18bac6d93')], material: 'Tweed', style: 'Regular', shopCategory: 1 },
      { name: 'Vest đen kèm túi da', category: 'VEST', price: 2390000, colors: ['Đen'], sizes: S_CLOTHES, images: [U('1772757844633-0f1e20b8a199')], material: 'Wool pha', style: 'Slim fit', shopCategory: 1 },
      { name: 'Sơ mi trắng dài tay nam', category: 'SO_MI', price: 390000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1552252059-9d77e4059ad1')], material: 'Cotton', style: 'Regular', shopCategory: 0 },
      { name: 'Sơ mi kẻ xanh trắng', category: 'SO_MI', price: 360000, colors: ['Xanh trắng'], sizes: S_CLOTHES, images: [U('1613461920867-9ea115fee900')], material: 'Cotton', style: 'Slim', shopCategory: 0 },
      { name: 'Sơ mi họa tiết hoa', category: 'SO_MI', price: 340000, colors: ['Nhiều màu'], sizes: S_CLOTHES, images: [U('1571153041245-5c72320bc914')], material: 'Lụa nhân tạo', style: 'Regular', shopCategory: 0 },
      { name: 'Sơ mi cổ điển treo giá', category: 'SO_MI', price: 380000, colors: ['Xanh', 'Trắng'], sizes: S_CLOTHES, images: [U('1489987707025-afc232f7ea0f')], material: 'Cotton', style: 'Regular', shopCategory: 0 },
      { name: 'Áo khoác da lộn nam', category: 'KHOAC_DA', price: 1890000, colors: ['Nâu'], sizes: S_CLOTHES, images: [U('1776843370483-4f793bc14739')], material: 'Da lộn', style: 'Regular' },
      { name: 'Giày tây da nâu', category: 'GIAY_DA', price: 1290000, colors: ['Nâu'], sizes: S_SHOES, images: [U('1490114538077-0a7f8cb49891')], material: 'Da bò', style: 'Oxford' },
    ],
  },
  {
    key: 'urbanhoodie', owner: 'Đỗ Minh Khang', shop_name: 'Urban Hoodie',
    description: 'Hoodie, áo nỉ, áo khoác phong cách đường phố.',
    address: '33 Tô Hiến Thành, Quận 10, TP. Hồ Chí Minh', phone: '0912000107', tax_code: '0309000107',
    bank: ['VPBank', '1500000107', 'DO MINH KHANG'],
    logo: U('1556821840-3a63f95609a7'), cover: U('1582719188393-bb71ca45dbb9'),
    shopCategories: ['Hoodie', 'Áo khoác'],
    vouchers: [
      { code: 'URBAN25K', name: 'Urban giảm 25k', type: 'FIXED', value: 25000, min: 300000, limit: 150 },
      { code: 'URBAN12', name: 'Urban giảm 12%', type: 'PERCENT', value: 12, max: 70000, min: 500000, limit: 60 },
    ],
    products: [
      { name: 'Hoodie xám chui đầu', category: 'HOODIE', price: 420000, colors: ['Xám'], sizes: S_CLOTHES, images: [U('1556821840-3a63f95609a7'), U('1564557287817-3785e38ec1f5')], material: 'Nỉ bông', style: 'Regular', shopCategory: 0 },
      { name: 'Hoodie trắng phối jeans', category: 'HOODIE', price: 450000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1620799140188-3b2a02fd9a77'), U('1601063476271-a159c71ab0b3')], material: 'Nỉ bông', style: 'Oversize', shopCategory: 0 },
      { name: 'Hoodie đen in chữ', category: 'HOODIE', price: 460000, colors: ['Đen'], sizes: S_CLOTHES, images: [U('1680292783974-a9a336c10366')], material: 'Nỉ', style: 'Oversize', shopCategory: 0 },
      { name: 'Hoodie đen basic', category: 'HOODIE', price: 390000, colors: ['Đen'], sizes: S_CLOTHES, images: [U('1579572331145-5e53b299c64e'), U('1757495404191-e94ed7e70046')], material: 'Nỉ', style: 'Regular', shopCategory: 0 },
      { name: 'Hoodie xanh lá in bướm', category: 'HOODIE', price: 480000, colors: ['Xanh lá'], sizes: S_CLOTHES, images: [U('1685354218016-3899c9ef79ad'), U('1685354217981-26c14a211bf8')], material: 'Nỉ bông', style: 'Oversize', shopCategory: 0 },
      { name: 'Hoodie vàng đen phối màu', category: 'HOODIE', price: 440000, colors: ['Vàng đen'], sizes: S_CLOTHES, images: [U('1609873814058-a8928924184a')], material: 'Nỉ', style: 'Regular', shopCategory: 0 },
      { name: 'Hoodie nâu basic', category: 'HOODIE', price: 410000, colors: ['Nâu'], sizes: S_CLOTHES, images: [U('1578768079052-aa76e52ff62e')], material: 'Nỉ', style: 'Regular', shopCategory: 0 },
      { name: 'Áo khoác phao nam', category: 'KHOAC_NAM', price: 890000, colors: ['Đen'], sizes: S_CLOTHES, images: [U('1552168212-9ceb61083ba0')], material: 'Polyester chần bông', style: 'Phao', shopCategory: 1 },
      { name: 'Áo khoác gió xám', category: 'TT_KHOAC', price: 520000, colors: ['Xám'], sizes: S_CLOTHES, images: [U('1625327009034-039a65fa3153')], material: 'Dù', style: 'Regular', shopCategory: 1 },
      { name: 'Áo khoác bomber nâu', category: 'KHOAC_NAM', price: 750000, colors: ['Nâu'], sizes: S_CLOTHES, images: [U('1591047139829-d91aecb6caea')], material: 'Kaki', style: 'Bomber', shopCategory: 1 },
    ],
  },
  {
    key: 'leatherco', owner: 'Bùi Phương Linh', shop_name: 'Leather & Co',
    description: 'Túi da, túi đeo chéo, túi tote. Da thật, khâu tay.',
    address: '71 Hàng Bông, Hoàn Kiếm, Hà Nội', phone: '0912000108', tax_code: '0109000108',
    bank: ['Sacombank', '0600000108', 'BUI PHUONG LINH'],
    logo: U('1598532163257-ae3c6b2524b6'), cover: U('1590874103328-eac38a683ce7'),
    shopCategories: ['Túi đeo vai', 'Túi đeo chéo'],
    vouchers: [
      { code: 'LEATHER60K', name: 'Leather & Co giảm 60k', type: 'FIXED', value: 60000, min: 800000, limit: 80 },
      { code: 'LEATHER10', name: 'Leather & Co giảm 10%', type: 'PERCENT', value: 10, max: 120000, min: 1000000, limit: 50 },
    ],
    products: [
      { name: 'Túi xách da nâu cổ điển', category: 'TUI', price: 1290000, colors: ['Nâu'], sizes: S_ONE, images: [U('1598532163257-ae3c6b2524b6'), U('1590874103328-eac38a683ce7')], material: 'Da bò', style: 'Túi xách tay', shopCategory: 0 },
      { name: 'Túi da đỏ nắp gập', category: 'TUI', price: 1190000, colors: ['Đỏ'], sizes: S_ONE, images: [U('1584917865442-de89df76afd3')], material: 'Da bò', style: 'Túi đeo vai', shopCategory: 0 },
      { name: 'Túi da đen khóa bạc', category: 'TUI', price: 1350000, colors: ['Đen'], sizes: S_ONE, images: [U('1614179689702-355944cd0918')], material: 'Da bò', style: 'Túi đeo vai', shopCategory: 0 },
      { name: 'Túi đeo chéo da nâu', category: 'TUI', price: 890000, colors: ['Nâu'], sizes: S_ONE, images: [U('1600857062241-98e5dba7f214')], material: 'Da bò', style: 'Đeo chéo', shopCategory: 1 },
      { name: 'Túi chần bông màu be', category: 'TUI', price: 1090000, colors: ['Be'], sizes: S_ONE, images: [U('1758171692659-024183c2c272')], material: 'Da cừu', style: 'Túi đeo vai', shopCategory: 0 },
      { name: 'Túi trắng mini', category: 'TUI', price: 790000, colors: ['Trắng'], sizes: S_ONE, images: [U('1682745230951-8a5aa9a474a0')], material: 'Da tổng hợp', style: 'Túi xách tay', shopCategory: 0 },
      { name: 'Túi da nâu khóa vàng', category: 'TUI', price: 1490000, colors: ['Nâu'], sizes: S_ONE, images: [U('1774702535771-eec0c74d6cb9')], material: 'Da bò', style: 'Túi xách tay', shopCategory: 0 },
      { name: 'Túi da đen dáng hộp', category: 'TUI', price: 1250000, colors: ['Đen'], sizes: S_ONE, images: [U('1705909237050-7a7625b47fac')], material: 'Da bò', style: 'Túi đeo vai', shopCategory: 0 },
      { name: 'Túi satchel da xám khóa vàng', category: 'TUI', price: 1390000, colors: ['Xám'], sizes: S_ONE, images: [U('1605733513597-a8f8341084e6')], material: 'Da bò', style: 'Satchel', shopCategory: 1 },
      { name: 'Túi da xanh dương', category: 'TUI', price: 1150000, colors: ['Xanh dương'], sizes: S_ONE, images: [U('1594223274512-ad4803739b7c')], material: 'Da bò', style: 'Túi đeo vai', shopCategory: 0 },
    ],
  },
  {
    key: 'stepup', owner: 'Ngô Gia Huy', shop_name: 'Step Up Sneaker',
    description: 'Giày sneaker, giày chạy bộ, boot da. Đổi size trong 7 ngày.',
    address: '204 Cầu Giấy, Cầu Giấy, Hà Nội', phone: '0912000109', tax_code: '0109000109',
    bank: ['TPBank', '0300000109', 'NGO GIA HUY'],
    logo: U('1656164753657-8ff832063a71'), cover: U('1650751909769-f918d36bab92'),
    shopCategories: ['Sneaker', 'Boot và giày da'],
    vouchers: [
      { code: 'STEPUP50K', name: 'Step Up giảm 50k', type: 'FIXED', value: 50000, min: 700000, limit: 100 },
      { code: 'STEPUP10', name: 'Step Up giảm 10%', type: 'PERCENT', value: 10, max: 100000, min: 800000, limit: 60 },
    ],
    products: [
      { name: 'Giày sneaker trắng cam', category: 'SNEAKER', price: 890000, colors: ['Trắng cam'], sizes: S_SHOES, images: [U('1560769629-975ec94e6a86')], material: 'Vải lưới', style: 'Sneaker', shopCategory: 0 },
      { name: 'Giày sneaker đỏ trắng', category: 'SNEAKER', price: 950000, colors: ['Đỏ trắng'], sizes: S_SHOES, images: [U('1656944227421-416b1d2186c9'), U('1656944227480-98180d2a5155')], material: 'Da tổng hợp', style: 'Sneaker', shopCategory: 0 },
      { name: 'Giày sneaker trắng tối giản', category: 'SNEAKER', price: 790000, colors: ['Trắng'], sizes: S_SHOES, images: [U('1656164753657-8ff832063a71')], material: 'Da tổng hợp', style: 'Sneaker', shopCategory: 0 },
      { name: 'Giày sneaker trắng đen', category: 'SNEAKER', price: 820000, colors: ['Trắng đen'], sizes: S_SHOES, images: [U('1656164603279-b989e21168ba')], material: 'Da tổng hợp', style: 'Sneaker', shopCategory: 0 },
      { name: 'Giày chạy bộ đen xanh', category: 'TT_GIAY', price: 1090000, colors: ['Đen xanh'], sizes: S_SHOES, images: [U('1678802910315-b1bf6ca9f6a6')], material: 'Vải lưới', style: 'Chạy bộ', shopCategory: 0 },
      { name: 'Giày chạy bộ nhẹ', category: 'TT_GIAY', price: 990000, colors: ['Trắng'], sizes: S_SHOES, images: [U('1637437757614-6491c8e915b5')], material: 'Vải lưới', style: 'Chạy bộ', shopCategory: 0 },
      { name: 'Giày chạy bộ trắng đường phố', category: 'TT_GIAY', price: 1050000, colors: ['Trắng'], sizes: S_SHOES, images: [U('1460353581641-37baddab0fa2')], material: 'Vải lưới', style: 'Chạy bộ', shopCategory: 0 },
      { name: 'Boot da nâu cổ lửng', category: 'GIAY_DA', price: 1590000, colors: ['Nâu'], sizes: S_SHOES, images: [U('1479064555552-3ef4979f8908')], material: 'Da bò', style: 'Boot', shopCategory: 1 },
      { name: 'Giày tây da nâu kèm hộp', category: 'GIAY_DA', price: 1390000, colors: ['Nâu'], sizes: S_SHOES, images: [U('1490114538077-0a7f8cb49891')], material: 'Da bò', style: 'Oxford', shopCategory: 1 },
      { name: 'Giày canvas cổ cao', category: 'SNEAKER', price: 590000, colors: ['Đen trắng'], sizes: S_SHOES, images: [U('1582552938357-32b906df40cb')], material: 'Canvas', style: 'Cổ cao', shopCategory: 0 },
    ],
  },
  {
    key: 'thudong', owner: 'Đặng Khánh Vy', shop_name: 'Thu Đông Atelier',
    description: 'Áo khoác, áo len, cardigan cho mùa lạnh. Phom thanh lịch, giữ ấm tốt.',
    address: '15 Quang Trung, Hà Đông, Hà Nội', phone: '0912000110', tax_code: '0109000110',
    bank: ['HDBank', '0680000110', 'DANG KHANH VY'],
    logo: U('1562347174-7370ad83dc47'), cover: U('1551232864-3f0890e580d9'),
    shopCategories: ['Áo khoác nữ', 'Áo khoác nam', 'Áo len'],
    vouchers: [
      { code: 'THUDONG70K', name: 'Thu Đông giảm 70k', type: 'FIXED', value: 70000, min: 900000, limit: 70 },
    ],
    products: [
      { name: 'Áo măng tô đỏ nữ', category: 'KHOAC_NU', price: 1490000, colors: ['Đỏ'], sizes: S_CLOTHES, images: [U('1562347174-7370ad83dc47')], material: 'Dạ', style: 'Dáng dài', shopCategory: 0 },
      { name: 'Áo khoác gió xanh rêu nữ', category: 'TT_KHOAC', price: 590000, colors: ['Xanh rêu'], sizes: S_CLOTHES, images: [U('1589591990984-68a20755020d')], material: 'Dù', style: 'Regular', shopCategory: 0 },
      { name: 'Áo khoác da đen nam', category: 'KHOAC_DA', price: 1690000, colors: ['Đen'], sizes: S_CLOTHES, images: [U('1485742217969-f1e4cd444fe8'), U('1553591589-2e96ef7eca65')], material: 'Da cừu', style: 'Biker', shopCategory: 1 },
      { name: 'Áo khoác da nâu nam', category: 'KHOAC_DA', price: 1750000, colors: ['Nâu'], sizes: S_CLOTHES, images: [U('1614252368727-99517bc90d7b'), U('1700993443774-306a87b16ae1')], material: 'Da bò', style: 'Regular', shopCategory: 1 },
      { name: 'Áo khoác da đen lót lông', category: 'KHOAC_DA', price: 1890000, colors: ['Đen'], sizes: S_CLOTHES, images: [U('1621774404932-6c1016051fa5'), U('1675877879221-871aa9f7c314')], material: 'Da cừu', style: 'Regular', shopCategory: 1 },
      { name: 'Áo khoác đen kèm mũ', category: 'KHOAC_NAM', price: 790000, colors: ['Đen'], sizes: S_CLOTHES, images: [U('1654719796836-62b889d4598d')], material: 'Kaki', style: 'Regular', shopCategory: 1 },
      { name: 'Áo len cổ tròn nhiều màu', category: 'LEN_NU', price: 450000, colors: ['Kem', 'Hồng', 'Xanh'], sizes: S_CLOTHES, images: [U('1582719188393-bb71ca45dbb9')], material: 'Len', style: 'Regular', shopCategory: 2 },
      { name: 'Áo len xám phối jeans', category: 'LEN_NU', price: 480000, colors: ['Xám'], sizes: S_CLOTHES, images: [U('1556905055-8f358a7a47b2')], material: 'Len', style: 'Regular', shopCategory: 2 },
      { name: 'Combo 5 áo khoác thu đông', category: 'KHOAC_NAM', price: 2990000, colors: ['Nhiều màu'], sizes: S_CLOTHES, images: [U('1551232864-3f0890e580d9')], material: 'Nhiều chất liệu', style: 'Regular', shopCategory: 1 },
      { name: 'Áo blazer nữ trắng', category: 'KHOAC_NU', price: 890000, colors: ['Trắng'], sizes: S_CLOTHES, images: [U('1549062572-544a64fb0c56')], material: 'Tuyết mưa', style: 'Regular', shopCategory: 0 },
    ],
  },
];

export const BUYERS = [
  { key: 'an', fullname: 'Nguyễn Văn An', phone: '0983000201', address: '12 Nguyễn Trãi, Thanh Xuân, Hà Nội' },
  { key: 'binh', fullname: 'Trần Thị Bình', phone: '0983000202', address: '45 Xuân Thủy, Cầu Giấy, Hà Nội' },
  { key: 'chi', fullname: 'Lê Quỳnh Chi', phone: '0983000203', address: '8 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội' },
  { key: 'dung', fullname: 'Phạm Tiến Dũng', phone: '0983000204', address: '102 Cách Mạng Tháng 8, Quận 3, TP. Hồ Chí Minh' },
  { key: 'giang', fullname: 'Hoàng Hương Giang', phone: '0983000205', address: '27 Trần Phú, Hà Đông, Hà Nội' },
  { key: 'khoa', fullname: 'Võ Đăng Khoa', phone: '0983000206', address: '66 Võ Văn Tần, Quận 3, TP. Hồ Chí Minh' },
];

/** Nhận xét mẫu theo số sao */
export const COMMENTS: Record<number, (string | null)[]> = {
  5: ['Hàng đẹp, đúng như ảnh, giao nhanh.', 'Chất vải rất ổn, mặc mát, sẽ ủng hộ tiếp.', 'Đóng gói cẩn thận, size chuẩn.', 'Mua lần hai rồi, vẫn rất hài lòng.', null],
  4: ['Sản phẩm tốt, màu ngoài hơi khác ảnh một chút.', 'Đẹp, nhưng giao hơi lâu.', 'Chất lượng ổn so với giá.', null],
  3: ['Tạm ổn, đường may chưa thật kỹ.', 'Size hơi rộng so với bảng size.'],
  2: ['Màu không giống ảnh lắm.'],
};
