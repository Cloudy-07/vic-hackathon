# Quy trình triển khai và nghiệm thu

## 1. Chuẩn bị đích ghi

Chủ dự án cung cấp tên tenant, namespace, bucket, email người giữ quyền Admin và địa chỉ ứng dụng pilot. Đặt credential bằng cơ chế secret của môi trường chạy. Không chép mật khẩu, token, CV hay lịch sử chat vào Git hoặc biên bản. Xác nhận quyền tạo và đọc tài nguyên bằng credential pilot. Ghi phiên bản code và cấu hình triển khai hiện hành để có thể phục hồi.

## 2. Khởi tạo

Đối chiếu SYNAPSEONE_TENANT, SYNAPSEONE_BASE_DATABASE, SYNAPSEONE_OCS_BUCKET, JWT_SECRET và CLIENT_URL với cấu hình đã duyệt. Xác minh các route, worker và SDK đều trỏ đến tenant pilot trước khi bật worker. Dùng bootstrap hiện có. Đọc danh sách warnings và đọc lại collection, ánh xạ vector, bucket, topic, queue từ dịch vụ. Chạy lại cùng cấu hình để phát hiện thao tác tạo trùng. Không chạy npm run seed trên pilot.

## 3. Chuẩn bị trải nghiệm trống và quản trị

Mở Welcome, trang đăng nhập và dashboard Admin trên database trống. Phân biệt trạng thái đang tải, lỗi tải và kết quả rỗng. Kiểm tra danh sách mentor kết thúc trạng thái loading khi trả về mảng rỗng. Đọc dashboard hai lần rồi kiểm tra collection nội dung để phát hiện dữ liệu mẫu tự sinh.

Tạo quản trị viên qua công cụ vận hành riêng, kiểm tra đúng đích, hash mật khẩu bằng hàm của backend và xử lý chạy lại an toàn. Xung đột email hoặc mã SV với thành viên đang tồn tại phải dừng để người vận hành đối chiếu. Dùng trình quản lý mật khẩu để bàn giao quyền truy cập. Form đăng ký công khai luôn tạo MEMBER.

## 4. Nghiệm thu

Dùng hai tài khoản thử được chủ dự án cho phép. Khi cần một người ngoài phòng để thử phân quyền, dùng một tài khoản kiểm thử riêng. Với các ca gửi thông báo hay tải tệp, dùng nội dung thử đã thống nhất và ghi rõ người nhận.

| Thao tác | Kết quả phải quan sát |
| --- | --- |
| Đăng ký rồi đăng nhập lại | Đúng hồ sơ, đúng vai trò. Đăng ký trùng email/mã SV bị từ chối. |
| Mentee tự truy cập API quản trị | Bị từ chối, dữ liệu và quyền tài khoản không đổi. |
| Nộp hồ sơ Mentor, duyệt trong Admin | Trước duyệt chưa được giới thiệu công khai, sau duyệt Mentee tìm được đúng người. |
| Mentee đặt một giờ trống, Mentor xác nhận | Hai lịch hiển thị cùng buổi, cùng giờ và trạng thái. Đặt lại cùng giờ bị chặn. |
| Mở phòng, gửi tin rồi tải lại | Hai bên thấy đúng tin. Người ngoài phòng không đọc được tin hoặc tệp riêng. |
| Khởi động lại backend và mở lại web | Hồ sơ và lịch đã tạo còn nguyên. Welcome chỉ phản ánh dữ liệu trong tenant pilot. |
| Nếu mở SOS, AI Twin và lộ trình trong pilot | Dùng dữ liệu thử đã thống nhất. Xác minh đúng Mentor nhận SOS, Twin lấy nguồn của Mentor đó và lộ trình gắn đúng buổi đã hoàn thành. |

Build từ gốc bằng `npm run build`. Chạy `npm run test:unit` để rà logic cục bộ. Các bộ integration và E2E có thể ghi dữ liệu, chỉ chạy bằng cấu hình và tài khoản kiểm thử tách biệt. Build đạt chưa xác nhận luồng online.

## 5. Mở pilot và quay lui

Mở truy cập cho nhóm đã chọn sau khi các luồng được đưa vào pilot đều đạt. Ghi phiên bản, môi trường đích, người kiểm tra, giờ kiểm tra, kết quả từng ca và lỗi còn lại. Chỉ lưu mã bản ghi thử hoặc ảnh đã che thông tin cá nhân.

Nếu phát hiện ghi nhầm môi trường, dữ liệu giả tự sinh hoặc lộ nội dung giữa các phòng, đóng truy cập pilot và dừng worker liên quan. Giữ dữ liệu để đối chiếu. Nếu lỗi nằm ở phiên bản ứng dụng, phục hồi bản ứng dụng tương thích với database pilot, kiểm tra lại quyền và số bản ghi trước khi mở lại. Không trỏ người dùng thật về tenant demo để xử lý sự cố.
