# Hướng dẫn xuất file `.exe` Windows bằng Electron

Dự án đã được cấu hình sẵn file `electron/main.cjs` và `electron-builder.json`. Bạn chỉ cần tải/xuất mã nguồn về máy tính Windows và chạy vài lệnh bên dưới.

## Bước 1 — Chuẩn bị trên máy Windows
1. Cài đặt **Node.js LTS** (phiên bản 20 hoặc 22) từ [nodejs.org](https://nodejs.org/).
2. Giải nén mã nguồn dự án vào một thư mục trên máy (ví dụ: `D:\LoiHangSong`).
3. Mở **Terminal / PowerShell / Command Prompt** tại thư mục dự án đó.

## Bước 2 — Cài đặt thư viện & đóng gói Electron
Chạy lần lượt các lệnh sau:

```bash
npm install
npm install --save-dev electron electron-builder
npm run build
npx electron-builder --win --config electron-builder.json
```

> Lưu ý: Quá trình tải `electron` và tạo `.exe` lần đầu mất khoảng 2–5 phút tùy tốc độ mạng.

## Bước 3 — Lấy file `.exe` đã xuất
Sau khi hoàn tất, mở thư mục **`release/`** trong dự án:
- **`Loi Hang Song Setup x.x.x.exe`**: File bộ cài đặt Windows (tự tạo biểu tượng ngoài Desktop và Start Menu).
- **`Loi Hang Song x.x.x.exe`**: File chạy trực tiếp (Portable, chép vào USB mang đi dùng ngay).

## Chạy thử cửa sổ Electron trước khi xuất `.exe` (tùy chọn)
```bash
npm run build
npx electron electron/main.cjs
```

## Lưu ý về dữ liệu và hình nền PowerPoint
- `electron/main.cjs` chạy một máy chủ nội bộ an toàn ngay trên máy (`127.0.0.1`), nhờ đó toàn bộ **hình nền `/src/assets/images/...`**, **bài giảng/ảnh nền PowerPoint trong IndexedDB**, và **Thánh ca tiếng Việt & Ê-đê** đều hoạt động ổn định giống hệt bản web mà không cần internet.
- **Chế độ hai màn hình độc lập (như PowerPoint):** Khi nối máy chiếu hoặc TV làm màn hình phụ (chế độ Extend / Mở rộng trong Windows), bấm **Mở màn 2** trên thanh trên cùng — ứng dụng `.exe` sẽ tự động dò màn hình thứ 2 và mở cửa sổ chiếu toàn màn hình thẳng lên máy chiếu, trong khi màn hình máy tính vẫn giữ nguyên bàn soạn và thanh điều khiển phát trực tiếp.
- Nếu muốn đổi biểu tượng `.ico` riêng cho Windows, bạn có thể thay tệp `public/pwa-512x512.png` hoặc trỏ `"icon"` trong `electron-builder.json` sang tệp `.ico` (`256×256`).
