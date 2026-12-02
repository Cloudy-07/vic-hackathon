# YÊU CẦU XÂY DỰNG DỰ ÁN HACKATHON: UNIMENTOR (Next-Gen AI Mentorship Platform)

## 1. Mục đích & Giá trị đột phá
Xây dựng **Unimentor (bản MVP thi Hackathon)** – nền tảng kết nối **Mentor – Mentee 1–1 thế hệ mới dành cho sinh viên**. Dự án giải quyết triệt để 4 nỗi đau thực tế của sinh viên bằng công nghệ AI, thời gian thực và đồ thị tri thức:
1. Mentor bận không trả lời được câu hỏi lặp lại → **Bản sao AI của Mentor (Mentor AI Twin 24/7)**.
2. Kẹt bug / bí bài gấp trước giờ thi, không thể chờ đặt lịch → **Chế độ SOS 15 phút (kiểu Grab)**.
3. Tư vấn xong dễ quên, không hành động → **Biến đoạn chat thành Lộ trình học tập tự động (Auto-Roadmap)**.
4. Thiếu động lực cống hiến lâu dài → **Cây gia phả tri thức (Mentorship Knowledge Graph)** trực quan hóa sự lan tỏa.

## 2. Tài liệu hạ tầng & Dịch vụ (SynapseOne)
Hãy đọc toàn bộ tài liệu API và dịch vụ của nền tảng **SynapseOne** tại đường dẫn sau:
> (https://cloud.synapseone.space/api-docs)

Dựa trên tài liệu đó, hãy tự thiết kế kiến trúc và tận dụng tối đa các dịch vụ phù hợp nhất của SynapseOne (xác thực, lưu trữ dữ liệu, vector/tìm kiếm ngữ nghĩa, đồ thị/graph, gọi AI, lưu file, khóa đồng thời/cache, dòng sự kiện realtime, hàng đợi/tự động hóa và thông báo).

## 3. Yêu cầu cốt lõi & Thiết kế
1. **Dữ liệu thật – Chạy thật:** Mọi thao tác đăng ký, chat AI, nhận kèo SOS, đặt lịch, vẽ đồ thị đều đọc/ghi thật qua SynapseOne.
2. **Phân quyền tinh gọn:**
   - Hệ thống chỉ có 2 vai trò: `MEMBER` và `ADMIN`.
   - Mọi sinh viên đăng ký đều là `MEMBER` (Mentee). Khi nộp hồ sơ và được Admin duyệt (`approval_status = APPROVED`) sẽ mở khóa đặc quyền Mentor (vẫn giữ đầy đủ quyền Mentee).
3. **Chuẩn hóa sinh viên:**
   - Hỗ trợ nhập Mã sinh viên (`2 số khóa K15–K26 + 2 chữ mã ngành + 3 số`, VD: `23IT432`) khớp với 7 ngành: `IT` (CNPM), `GT` (Công nghệ game), `DA` (Thiết kế mỹ thuật số), `EF` (QTKD), `EL` (E-Logistics), `DM` (Marketing), `CE` (Kỹ thuật máy tính).
4. **Nhận diện UI/UX hiện đại:**
   - Màu chủ đạo: `#0A5C36` (Deep Pine Green); Màu nhấn: `#FF69B4` (Dusty Blossom Rose); Nền: `#f5f8f7`; Font: `Be Vietnam Pro`; giao diện sạch, responsive, có hiệu ứng trực quan đẹp mắt để trình diễn.

## 4. Phạm vi chức năng MVP (Luồng lõi + 4 Tính năng đột phá)

### A. Xác thực & Duyệt Mentor nhanh
- Đăng ký, Đăng nhập, Đăng xuất.
- Mentee nộp đơn làm Mentor (nhập chuyên môn, kinh nghiệm, tải lên CV/ghi chú học tập làm nguồn tri thức cho AI Twin).
- **Trang Admin tinh gọn:** 1 trang duy nhất để Admin bấm **Duyệt / Từ chối** hồ sơ Mentor (phục vụ demo nhanh).

### B. Gợi ý Mentor thông minh & Bản sao AI (Mentor AI Twin 24/7)
- **AI Matching:** Mentee nhập nhu cầu bằng ngôn ngữ tự nhiên → Hệ thống trả về **Top 3 Mentor phù hợp nhất** kèm lý do khớp và gợi ý 3 câu hỏi mẫu.
- **Mentor AI Twin:** Trên trang hồ sơ Mentor, Mentee có thể chat trực tiếp với **Bản sao AI** được huấn luyện từ CV/ghi chú/FAQ của riêng Mentor đó. Nếu AI Twin chưa giải quyết hết vấn đề sâu, giao diện hiển thị nút chuyển sang **Đặt lịch gặp Mentor thật**.

### C. Chế độ "SOS 15 phút" (Hỏi bài / Fix bug khẩn cấp)
- Mentee bấm nút **SOS**, chọn tag chuyên môn (VD: `React`, `SQL`, `IELTS`) và mô tả nhanh lỗi/câu hỏi.
- Hệ thống phát tín hiệu realtime tới các Mentor đang online đúng chuyên môn.
- **Cơ chế tranh kèo (chống trùng):** Mentor nào bấm **"Nhận kèo"** đầu tiên sẽ chiếm quyền (các Mentor khác lập tức thấy trạng thái *Đã có người nhận*), đồng thời mở ngay phòng chat đếm ngược **15 phút** để gỡ rối nhanh.

### D. Đặt lịch 1–1, Chat Realtime & Auto-Roadmap
- Mentor tạo/xóa nhanh khung giờ rảnh (`AVAILABLE`); Mentee chọn khung giờ, nhập mục tiêu và gửi yêu cầu (`PENDING`) → đẩy thông báo realtime cho Mentor.
- Mentor bấm **Xác nhận (`CONFIRMED`)**, **Từ chối (`REJECTED`)**, hoặc **Hoàn thành (`COMPLETED`)**.
- **Phòng Chat 1–1 Realtime:** Mở khóa khi lịch hẹn `CONFIRMED`/`COMPLETED` (hỗ trợ gửi tin nhắn + 1 ảnh/tệp).
- **Auto-Roadmap (Tự động hóa sau buổi học):** Khi Mentor bấm `COMPLETED`, hệ thống tự động dùng AI trích xuất nội dung đoạn chat thành một **Checklist lộ trình học tập có hạn chót** (gắn vào trang cá nhân của Mentee để tick hoàn thành), đồng thời kích hoạt quy trình tự động hẹn lịch gửi thông báo nhắc tiến độ cho Mentee và mở form đánh giá 1–5 sao.

### E. Cây gia phả tri thức (Mentorship Knowledge Graph)
- Một trang hiển thị **sơ đồ mạng lưới tương tác (Interactive Graph)** thể hiện mối quan hệ lan tỏa tri thức: *Mentor A → hướng dẫn Mentee B → Mentee B trở thành Mentor hướng dẫn C, D*.
- Bấm vào từng nút (node) sẽ hiển thị thông tin tóm tắt: tên, khóa, chuyên ngành, số buổi đã hỗ trợ và kỹ năng nổi bật.

*(Lưu ý: KHÔNG xây dựng Diễn đàn, Kho tài liệu PDF, Báo cáo vi phạm hay Admin Dashboard phức tạp để đảm bảo tốc độ và độ ổn định tuyệt đối cho bản thi Hackathon).*

## 5. Kết quả mong đợi
1. **Bảng ánh xạ dịch vụ SynapseOne:** Trình bày rõ từng tính năng (A → E) sử dụng dịch vụ nào của SynapseOne và lý do chọn.
2. **Mã nguồn hoàn chỉnh, chạy mượt end-to-end:** Chia module rõ ràng, xử lý lỗi tốt để không bị crash khi demo trực tiếp.
3. **Kịch bản dữ liệu mẫu (Seed script):** Tạo sẵn 1 Admin, 4–5 Mentor đã duyệt (có sẵn dữ liệu cho AI Twin, khung giờ rảnh và sẵn các mối quan hệ nối tiếp để **Cây gia phả tri thức** hiển thị đẹp ngay lập tức), cùng 1 tài khoản Mentee.
4. **Hướng dẫn chạy nhanh (`README.md`):** Cách điền `.env` kết nối SynapseOne và lệnh khởi chạy trong chưa đầy 5 phút.