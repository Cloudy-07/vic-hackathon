# Unimentor · Pilot dữ liệu thật trong 120 phút

**Có thể nhắm mốc hai giờ cho một pilot nhóm nhỏ** nếu đã có tenant SynapseOne riêng, credential đủ quyền, người giữ tài khoản quản trị và hai người thử luồng Mentor/Mentee. Đây là ước tính triển khai và kiểm tra. Việc mở rộng cho toàn trường cần đánh giá riêng về vận hành, phục hồi và xác minh danh tính.

## Cách dùng

1. Đọc [thiết kế và lịch thực hiện](01-ke-hoach.md) để chốt đầu vào và phạm vi.
2. Làm theo [quy trình vận hành và nghiệm thu](02-quy-trinh.md) để kiểm soát nơi dữ liệu được ghi.
3. Dùng [bốn prompt triển khai](03-prompts.md) theo thứ tự. Mỗi prompt có đầu ra dùng được cho bước sau.

## Phạm vi đề xuất

Giữ SynapseBase và API hiện có. Khởi tạo môi trường trống, cho sinh viên tự đăng ký và cho Mentor nộp hồ sơ để Admin duyệt. Tên, kỹ năng, lịch trống, mục tiêu và tin nhắn đến từ chính người tham gia. Số liệu và đánh giá trên Welcome chỉ xuất hiện khi có dữ liệu tương ứng. Đợt đầu ưu tiên nhóm được mời và một luồng hoàn chỉnh từ đăng ký đến trao đổi. Import CSV hàng loạt, SSO trường và chuyển sang PostgreSQL là các hạng mục riêng.

**Trạng thái hiện tại:** Đây là bộ kế hoạch. Database pilot, tài khoản và dữ liệu thật chưa được tạo trong lần lập tài liệu này.
