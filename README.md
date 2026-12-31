# Hệ Thống Điểm Danh Giáo Lý & Tra Cứu Phụ Huynh

Ứng dụng web quản lý giáo lý thiếu nhi xây dựng bằng **Next.js 15 (App Router, TypeScript) + Tailwind CSS**, tích hợp quét mã **QR Code**, lưu trữ trực tiếp trên **Google Trang tính (Google Sheets)** và trích xuất danh sách thiếu nhi từ hình ảnh bằng **Gemini AI**.

> **Phát triển bởi:** PX Phan Đức Hòa

---

## Công nghệ sử dụng

- **Frontend & Backend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Quét mã QR:** `html5-qrcode` (hỗ trợ `BarcodeDetector` phần cứng, đèn Flash, chọn camera)
- **Cơ sở dữ liệu:** Google Trang tính qua **Google Apps Script Web App** (khuyên dùng) hoặc **Google Sheets API (Service Account)**, có chế độ **Demo local** khi chưa cấu hình
- **Trí tuệ nhân tạo (OCR):** Google Gemini Vision API (tự động nén ảnh phía trình duyệt, retry & chuyển model dự phòng khi quá tải)
- **Bảo mật:** Phiên đăng nhập ký HMAC-SHA256 (`httpOnly` cookie), băm mật khẩu `scrypt`, giới hạn tần suất (rate limiting), bảo vệ khóa bí mật `APPS_SCRIPT_SECRET`, khóa ghi đồng thời `LockService` trên Google Sheets

---

## Tóm tắt các tính năng hiện có

### 1. Cổng Phụ huynh (`/`)
- **Màn hình chào mừng (Welcome Overlay):** Hiển thị logo (hỗ trợ SVG/PNG/JPG) và tên trang web kèm hiệu ứng animation tùy chỉnh (bật/tắt và chọn hiệu ứng trong Admin), phủ ngay từ lần tải trang đầu tiên.
- **Quét mã QR thẻ thiếu nhi:**
  - Camera **mặc định tắt**, chỉ khởi động khi người dùng bấm nút **Bật Camera quét QR**.
  - Tự động chọn **camera chính mặt sau** trên điện thoại; hiển thị danh sách **chọn webcam** trên máy tính.
  - Hỗ trợ nút **Bật/Tắt đèn Flash**, khung quét lớn, và tự động tách mã học viên từ đường link QR (ví dụ `.../2023006` → `2023006`).
  - Có ô nhập mã học viên thủ công dự phòng.
- **Popup tra cứu nhanh:**
  - Hiện popup loading ngay khi nhận mã, chào phụ huynh theo tên thiếu nhi.
  - **Kiểm tra đi lễ:** Tự động ghép mã học viên vào đường link cấu hình sẵn (VD: `https://tini.thongtinxuanloc.com/hv/thaixuan/[ma_hoc_vien]`) và mở trang kiểm tra đi lễ.
  - **Kiểm tra điểm bài học & Điểm danh:** Xem điểm từng bài lọc theo **Học kỳ 1 / Học kỳ 2**, điểm trung bình, và **Lịch điểm danh giáo lý theo tháng** trực quan.
  - Nếu mã không có trong dữ liệu lớp: thông báo liên hệ giáo lý viên và tự động đếm ngược **5 giây** để chuyển thẳng sang trang kiểm tra đi lễ.

### 2. Cổng Giáo lý viên & Quản trị viên (`/admin`)
- **Phân quyền rõ ràng:**
  - **Giáo lý viên (`glv`):** 3 chức năng — *Điểm danh*, *Nhập điểm*, *Danh sách thiếu nhi*.
  - **Quản trị viên (`admin`):** 4 chức năng — thêm mục *Cài đặt hệ thống*.
- **Chế độ 1 — Điểm danh giáo lý siêu nhanh:**
  - 3 trạng thái: **Có mặt**, **Có phép**, **Không phép**.
  - Tự động khóa/mở theo **2 ngày học trong tuần** đã cấu hình và nhận diện **ngày nghỉ lễ** (kèm lý do nghỉ).
  - Tùy chọn **Quét liên tục** (lưu ngay + phản hồi rung + thông báo góc trái) hoặc **Tắt quét liên tục** (hiện popup xác nhận tên thiếu nhi trước khi điểm danh).
  - Lưu tạm tức thời (`localStorage`, độ trễ 0ms) hiển thị **bong bóng góc phải màn hình** (kiểu Messenger) đếm số lượt chờ, bấm 1 nút để **đồng bộ hàng loạt** lên Google Sheets.
- **Chế độ 2 — Nhập điểm bài học:**
  - Quét mã QR hoặc nhập mã học viên, chọn **Học kỳ 1 / Học kỳ 2** và chọn **tên bài học** từ danh mục có sẵn.
  - Tự động chặn bỏ trống điểm và chặn nhập trùng bài trong cùng học kỳ.
- **Chế độ 3 — Danh sách thiếu nhi:**
  - Tìm kiếm theo mã, tên thánh, họ tên, SĐT; lọc theo lớp.
  - Xem hồ sơ chi tiết (điểm bài học, lịch điểm danh, link TINI).
  - **Thêm mới / Chỉnh sửa / Xóa** thiếu nhi trực tiếp (đồng bộ lên Google Sheets & cập nhật bộ nhớ đệm ngay lập tức).
- **Chế độ 4 — Cài đặt hệ thống (Chỉ Admin):**
  - **Nhập thiếu nhi từ ảnh bằng AI (Gemini):** Hỗ trợ tải **nhiều ảnh cùng lúc**, xử lý tuần tự từng ảnh (có thanh tiến trình, nút dừng, thử lại từng ảnh lỗi), tự động **phát hiện & cảnh báo học viên trùng lặp** (trùng giữa các ảnh, trùng mã đã có trong hệ thống, hoặc trùng họ tên + ngày sinh), cho phép chỉnh sửa trực tiếp và đối chiếu ảnh gốc trước khi lưu.
  - **Lịch học & Ngày nghỉ:** Chọn 2 thứ điểm danh cố định trong tuần và thêm/xóa các ngày nghỉ lễ có lý do.
  - **Quản lý bài học:** Thêm/xóa danh sách bài học theo Học kỳ 1 và Học kỳ 2.
  - **Thống kê truy cập:** Theo dõi lượt phụ huynh mở web, lượt quét QR, lượt kiểm tra đi lễ.
  - **Quản lý tài khoản:** Tạo/sửa/xóa tài khoản Admin và GLV (có xác nhận mật khẩu và nút ẩn/hiện mật khẩu).
  - **Giao diện & Thương hiệu:** Đổi tên trang web, phụ đề, logo (URL hoặc dán mã SVG), cấu hình lớp phủ chào mừng (bật/tắt, chọn hiệu ứng logo & chữ, xem thử trực tiếp).
  - **Kết nối & API:** Kiểm tra trạng thái kết nối Google Sheets & Gemini AI theo thời gian thực, tùy chỉnh đường link tra cứu đi lễ TINI.
- **Trải nghiệm sử dụng:** Ghi nhớ mục đang mở khi tải lại trang (`F5`), lịch sử 20 thông báo gần nhất trên thanh menu, nút cuộn nhanh lên đầu trang, tối ưu Responsive cho điện thoại.

---

## Cấu trúc Google Trang tính

Khi chạy hàm `setupSheets` trong `google-apps-script/Code.gs`, hệ thống tự động tạo 5 sheet:

| Tên Sheet | Mục đích |
| --- | --- |
| `ThieuNhi` | Danh sách thiếu nhi (`MaThe`, `TenThanh`, `HoTen`, `NgaySinh`, `GioiTinh`, `Lop`, `SDTPhuHuynh`) |
| `DiemDanhGiaoLy` | Lịch sử điểm danh học giáo lý (`ID`, `Ngay`, `Gio`, `MaThe`, `HoTen`, `Lop`, `TrangThai`, `NguoiDiemDanh`) |
| `DiemBaiHoc` | Bảng điểm bài học theo học kỳ (`ID`, `Ngay`, `MaThe`, `HoTen`, `TenBaiHoc`, `Diem`, `NhanXet`, `NguoiCham`, `HocKy`) |
| `Admin` | Tài khoản đăng nhập Admin & GLV (mật khẩu được tự động băm bảo mật) |
| `CauHinh` | Lưu cấu hình trang web, lịch học, ngày nghỉ, danh mục bài học |

---

## Biến môi trường (Environment Variables)

Tạo file `.env.local` (tham khảo `.env.example`) khi chạy trên máy, hoặc khai báo trong **Vercel → Project Settings → Environment Variables**:

```env
# 1. Kết nối Google Trang tính (qua Apps Script Web App - Khuyên dùng)
GOOGLE_APPS_SCRIPT_URL=https://script.google.com/macros/s/.../exec
APPS_SCRIPT_SECRET=chuoi-bi-mat-khop-voi-Code-gs

# 2. Bảo mật phiên đăng nhập Admin/GLV (bắt buộc khi chạy Production)
AUTH_SECRET=chuoi-ngau-nhien-toi-thieu-32-ky-tu

# 3. Gemini AI (dùng cho tính năng đọc danh sách thiếu nhi từ ảnh)
GEMINI_API_KEY=AIza...

# (Tùy chọn) Hoặc kết nối bằng Google Sheets API Service Account thay cho Apps Script:
# GOOGLE_SHEET_ID=...
# GOOGLE_SERVICE_ACCOUNT_EMAIL=...
# GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

---

## Hướng dẫn cài đặt & chạy Local

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`:
- Trang phụ huynh: `http://localhost:3000`
- Trang quản trị / GLV: `http://localhost:3000/admin`

*(Khi chưa cấu hình Google Sheets, hệ thống chạy ở chế độ Demo local lưu vào thư mục `data/`.)*

---

## Hướng dẫn kết nối Google Trang tính (Apps Script)

1. Tạo một file **Google Trang tính** mới trên Google Drive.
2. Vào **Tiện ích mở rộng (Extensions) → Apps Script**.
3. Copy toàn bộ nội dung file `google-apps-script/Code.gs` dán vào trình soạn thảo Apps Script.
4. (Khuyên dùng) Vào **Cài đặt dự án (Project Settings) → Thuộc tính tập lệnh (Script Properties)**, thêm khóa `APPS_SCRIPT_SECRET` trùng với giá trị trong `.env.local` / Vercel.
5. Chọn hàm `setupSheets` và bấm **Chạy (Run)** 1 lần để tạo tự động 5 trang tính.
6. Bấm **Triển khai (Deploy) → Tạo bản triển khai mới (New deployment)**:
   - Loại: **Ứng dụng web (Web app)**
   - Thực thi với tư cách: **Tôi (Me)**
   - Ai có quyền truy cập: **Bất kỳ ai (Anyone)**
7. Copy đường link Web App dán vào biến `GOOGLE_APPS_SCRIPT_URL`.
8. *(Mỗi khi cập nhật file `Code.gs` mới, chọn **Quản lý bản triển khai → Chỉnh sửa → Phiên bản mới (New version) → Triển khai** để áp dụng.)*

---

## Triển khai lên Vercel (HTTPS cho Camera điện thoại)

1. Đẩy mã nguồn lên GitHub.
2. Vào [vercel.com](https://vercel.com), chọn **Import Project** và kết nối repository GitHub.
3. Khai báo các biến môi trường (`GOOGLE_APPS_SCRIPT_URL`, `APPS_SCRIPT_SECRET`, `AUTH_SECRET`, `GEMINI_API_KEY`) trong **Environment Variables**.
4. Nhấn **Deploy** — hệ thống tự động cấp SSL/HTTPS để mở camera quét QR mượt trên cả iOS và Android, đồng thời tự động cập nhật mỗi khi có commit mới lên nhánh `main`.
