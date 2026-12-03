# Thiết kế và lịch thực hiện

## Tận dụng những gì đang có

- Backend dùng [getBase](../../backend/src/synapse/client.ts) để chọn namespace theo biến SYNAPSEONE_BASE_DATABASE. Thiếu biến này sẽ dùng database mặc định. Chế độ pilot cần báo lỗi trước khi backend ghi dữ liệu nếu thiếu đích rõ ràng.
- [Bootstrap](../../backend/src/synapse/bootstrap.ts) khởi tạo hạ tầng, collection và ánh xạ vector. [Seed](../../backend/src/scripts/seed.ts) ghi cả người dùng, buổi hẹn, tin nhắn và đánh giá mẫu. Tách quyền chạy seed khỏi quy trình khởi động pilot.
- Database riêng chỉ cô lập SynapseBase. Bucket tệp, phiên Faststore, topic Stream, queue nhắc việc, tìm kiếm và thông báo dùng các dịch vụ khác. Phương án nhanh nhất là credential giới hạn ở tenant pilot riêng, cùng bucket và database được đặt tên rõ. Nếu chỉ có tenant demo, cần rà tên tài nguyên, chỉ mục và bộ lọc sự kiện của từng dịch vụ trước khi cho người thật vào.
- [Route đăng ký](../../backend/src/routes/auth.routes.ts) tạo tài khoản MEMBER và kiểm tra email, mã sinh viên. Bộ kiểm tra hiện chỉ nhận khóa K15–K26 và bảy mã ngành trong [constants](../../backend/src/config/constants.ts). Đối chiếu mã của nhóm thử trước khi mời. Mã hợp lệ về định dạng chưa chứng minh người đăng ký sở hữu mã đó.

## Dữ liệu đi vào hệ thống như thế nào?

| Dữ liệu | Nguồn thật | Khi nào hiển thị |
| --- | --- | --- |
| Tài khoản, ngành, khóa | Sinh viên điền form đăng ký | Sau khi backend lưu thành công |
| Hồ sơ Mentor, chuyên môn, tài liệu | Thành viên nộp hồ sơ và chọn tài liệu được phép chia sẻ | Mentor xuất hiện trong danh sách sau khi Admin duyệt |
| Lịch hẹn, tin nhắn | Mentee chọn giờ, Mentor xác nhận, hai bên trao đổi | Chỉ hai bên có quyền xem phòng |
| Đánh giá, lộ trình, số liệu | Đánh giá thật và buổi tư vấn thực tế | Chưa có đánh giá thì hiển thị trạng thái trống |

## Ngân sách 120 phút

| Phút | Người thực hiện | Công việc và đầu ra |
| --- | --- | --- |
| 0–15 | Chủ dự án + kỹ thuật | Chốt tenant, namespace, bucket, người quản trị, người thử và phạm vi truy cập. Ghi tên tài nguyên đã xác minh. |
| 15–40 | Kỹ thuật | Tách cấu hình pilot/demo, khóa seed ở pilot, đặt JWT secret riêng. Bootstrap hai lần và kiểm tra tài nguyên đúng đích. |
| 40–65 | Kỹ thuật | Ngăn dữ liệu mẫu tự sinh trong Admin, gỡ đăng nhập nhanh và số liệu mẫu ở chế độ pilot. Chụp trạng thái trống của Welcome và Admin. |
| 65–85 | Kỹ thuật + chủ dự án | Tạo Admin đầu tiên qua công cụ vận hành. Hai thành viên đăng ký, một người nộp hồ sơ Mentor và được duyệt. |
| 85–110 | Hai người thử + kỹ thuật | Chạy luồng đặt lịch, xác nhận, trao đổi và đăng nhập lại. Kiểm tra phân quyền và dữ liệu bền vững. |
| 110–120 | Chủ dự án | Đối chiếu bằng chứng với tiêu chí nghiệm thu, quyết định mở nhóm nhỏ hoặc tạm dừng. |

Nếu thiếu quyền ở phút 15, tiếp tục chuẩn bị code, build và kiểm tra local. Thời gian chờ cấp quyền làm lùi mốc chạy thật. Nếu còn lỗi cô lập hoặc quyền xem phòng ở phút 110, bàn giao bản thử nội bộ cùng lỗi cụ thể và giữ pilot ở trạng thái đóng.
