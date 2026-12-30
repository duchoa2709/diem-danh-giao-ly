# Web App Điểm Danh Giáo Lý & Tra Cứu Phụ Huynh (QR Code + Google Trang Tính)

Ứng dụng web xây dựng bằng **Next.js (TypeScript) + Tailwind CSS**, hỗ trợ quét mã **QR Code** trực tiếp bằng camera điện thoại, kết nối trực tiếp **Google Trang tính** và đồng bộ lịch đi lễ trong tuần từ trang web TINI (`tini.thongtinxuanloc.com`).

## Tính năng chính

1. **Màn hình chính gồm 2 chức năng:**
   - **Phụ huynh tra cứu (`/`)**: Tự động mở camera quét mã QR thẻ thiếu nhi để xem:
     - Hôm nay **đã đi lễ hay chưa**.
     - **Các ngày đi lễ trong tuần** (Thứ 2 → Chúa Nhật, đồng bộ từ TINI).
     - **Hồ sơ điểm bài học giáo lý** & điểm trung bình.
     - Lịch sử điểm danh học giáo lý.
   - **Giáo lý viên / Admin (`/admin`)**:
     - Đăng nhập bằng tài khoản quản trị (quản lý trực tiếp trong sheet `Admin`).
     - Sau khi đăng nhập sẽ hiện **Popup với 2 lựa chọn**:
       1. **Điểm danh học giáo lý** (quét mã QR liên tục, tự động chống điểm danh trùng trong ngày).
       2. **Quét mã để nhập điểm bài học** (quét mã QR → hiện tên bé → nhập điểm 0–10 và ghi chú).
     - Nút **Đồng bộ từ TINI** để kéo dữ liệu đi lễ trong tuần về Google Trang tính.

---

## Chạy thử nhanh trên máy (Local)

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`:
- Mã QR thử nghiệm sẵn: `GL001`, `GL002`, `GL003`
- Tài khoản Admin mặc định: `admin` / `admin123`

---

## Hướng dẫn kết nối Google Trang tính (Khuyên dùng - 2 phút)

1. Tạo một file **Google Trang tính** mới trên Google Drive.
2. Vào menu **Tiện ích mở rộng (Extensions) → Apps Script**.
3. Copy toàn bộ nội dung file `google-apps-script/Code.gs` dán vào trình soạn thảo Apps Script rồi lưu lại.
4. Chọn hàm `setupSheets` trên thanh công cụ và bấm **Chạy (Run)** 1 lần để tự động tạo 5 trang tính trực quan có màu sắc:
   - `ThieuNhi` (Danh sách thiếu nhi & mã QR)
   - `DiemDanhGiaoLy`
   - `DiemBaiHoc`
   - `DiLeTrongTuan`
   - `Admin`
5. Bấm **Triển khai (Deploy) → Tạo bản triển khai mới (New deployment)**:
   - Loại: **Ứng dụng web (Web app)**
   - Thực thi với tư cách: **Tôi (Me)**
   - Ai có quyền truy cập: **Bất kỳ ai (Anyone)**
6. Copy đường link Web App nhận được, tạo file `.env.local` (từ `.env.example`) và dán vào:

```env
GOOGLE_APPS_SCRIPT_URL=https://script.google.com/macros/s/.../exec
TINI_SYNC_URL=https://tini.thongtinxuanloc.com/glv?phone=0365114930&khoi_lop=l_39&loai=1
AUTH_SECRET=chuoi-bi-mat-cua-ban
```

*(Ngoài ra, ứng dụng cũng hỗ trợ kết nối qua **Google Sheets API Service Account** bằng 3 biến `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY` trong `.env.local`.)*

---

## Đưa lên mạng (Deploy Vercel để có HTTPS mở Camera trên điện thoại)

1. Đẩy thư mục dự án lên GitHub.
2. Vào [vercel.com](https://vercel.com), chọn **Import Project**.
3. Thêm các biến môi trường (`GOOGLE_APPS_SCRIPT_URL`, `TINI_SYNC_URL`, `AUTH_SECRET`) trong phần **Environment Variables**.
4. Nhấn **Deploy** — bạn sẽ có ngay đường link `https://...vercel.app` mở camera mượt trên cả iPhone lẫn Android.
