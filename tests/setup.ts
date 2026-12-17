import { vi } from 'vitest';

// Kiểm thử đơn vị không kết nối cơ sở dữ liệu hay Redis: thay hai kết nối dùng chung bằng đối tượng rỗng.
// Hàm nào lỡ gọi tới chúng sẽ lỗi ngay, nhờ vậy biết test đó không còn là kiểm thử đơn vị.
vi.mock('../src/lib/prisma', () => ({ prisma: {} }));
vi.mock('../src/lib/redis', () => ({ redis: {} }));
