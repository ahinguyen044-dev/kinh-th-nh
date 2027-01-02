# Hướng dẫn xuất file `.exe` Windows bằng Electron

Dự án đã được cấu hình sẵn file `electron/main.cjs` và `electron-builder.json`. Bạn chỉ cần tải/xuất mã nguồn về máy tính Windows và chạy vài lệnh bên dưới.

## Bước 1 — Chuẩn bị trên máy Windows
1. Cài đặt **Node.js LTS** (phiên bản 20 hoặc 22) từ [nodejs.org](https://nodejs.org/).
2. Giải nén mã nguồn dự án vào một thư mục trên máy (ví dụ: `D:\LoiHangSong`).
3. Mở **Terminal / PowerShell / Command Prompt** tại thư mục dự án đó.

## Bước 2 — Cài đặt thư viện & đóng gói Electron
Chạy lần lượt các lệnh sau:

```bash
npm install --legacy-peer-deps
npm install --save-dev --legacy-peer-deps electron electron-builder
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

## Bước 4 — Tự động đóng gói & cập nhật online qua GitHub Releases
Dự án đã cấu hình sẵn:
- **`electron-updater`** trong `electron/main.cjs` kết nối tới kho **`ahinguyen044-dev/kinh-th-nh`**.
- Cổng máy chủ nội bộ cố định **`127.0.0.1:41739`** giúp giữ nguyên toàn bộ bài giảng, Thánh ca, video, bộ đố và cài đặt sau mỗi lần mở lại hay cập nhật online.
- Quy trình tự động **`.github/workflows/release-exe.yml`**:

1. Mỗi khi bạn muốn phát hành bản `.exe` mới (sau khi đã đồng bộ mã nguồn lên GitHub):
   - **Cách dễ nhất (ngay trên web GitHub):** Mở kho `ahinguyen044-dev/kinh-th-nh` → tab **Actions** → chọn **Build & Release Windows EXE** → bấm **Run workflow** → nhập số phiên bản mới (ví dụ `1.0.1`) rồi bấm chạy.
   - **Hoặc bằng dòng lệnh Git:**
     ```bash
     git tag v1.0.1
     git push --tags
     ```
2. Đợi khoảng 3–5 phút, GitHub tự đóng gói Windows `Setup .exe`, `Portable .exe` và tệp cập nhật `latest.yml` rồi đăng lên mục **Releases**.
3. Trên máy tính đã cài bản **`Setup .exe`** (từ `v1.0.0` trở lên):
   - Mở ứng dụng khi có mạng → app tự kiểm tra bản mới (hoặc vào **Cài app / .exe → Tạo file .exe → Kiểm tra**).
   - Bấm **Tải bản cập nhật** → **Khởi động lại & cập nhật** là xong.

## Lưu ý về dữ liệu và hình nền PowerPoint
- `electron/main.cjs` chạy một máy chủ nội bộ an toàn ngay trên máy (`127.0.0.1:41739`), nhờ đó toàn bộ **hình nền `/src/assets/images/...`**, **bài giảng/ảnh nền PowerPoint và video trong IndexedDB**, và **Thánh ca tiếng Việt & Ê-đê** đều hoạt động ổn định giống hệt bản web mà không cần internet.
- **Chế độ hai màn hình độc lập (như PowerPoint):** Khi nối máy chiếu hoặc TV làm màn hình phụ (chế độ Extend / Mở rộng trong Windows), bấm **Mở màn 2** trên thanh trên cùng — ứng dụng `.exe` sẽ tự động dò màn hình thứ 2 và mở cửa sổ chiếu toàn màn hình thẳng lên máy chiếu, trong khi màn hình máy tính vẫn giữ nguyên bàn soạn và thanh điều khiển phát trực tiếp.
- Nếu muốn đổi biểu tượng `.ico` riêng cho Windows, bạn có thể thay tệp `public/pwa-512x512.png` hoặc trỏ `"icon"` trong `electron-builder.json` sang tệp `.ico` (`256×256`).

