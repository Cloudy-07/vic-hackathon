# Prompt triển khai theo từng chặng

Dùng trong repo Unimentor theo thứ tự. Truyền kết quả của chặng trước vào prompt tiếp theo. Thay các giá trị trong ngoặc vuông bằng tên môi trường hoặc tham chiếu tới secret đã cấu hình. Tên biến chế độ pilot và công cụ tạo Admin là phần cần thiết kế trong đợt này.

## Prompt 1 · Xác định đích và cô lập hạ tầng

> Bạn đang triển khai pilot Unimentor trên [tenant], database [namespace], bucket [bucket]. Đọc backend/src/config/env.ts, config/constants.ts, index.ts và toàn bộ backend/src/synapse. Truy vết từ route đến SDK để lập bảng đích ghi cho Base, Faststore, OCS, Stream, Queue, Search, Flow và Notifications. Kiểm tra cả key phiên, cache AI và worker. Chỉ hiển thị tên cấu hình và tài nguyên. Cài chế độ pilot rõ ràng, dừng khởi động trước mọi thao tác ghi nếu thiếu đích hoặc JWT secret riêng. Chặn script seed khi ở pilot. Tái sử dụng bootstrap và getBase. Giữ lệnh demo hiện có cho môi trường phát triển. Cập nhật cấu hình mẫu bằng placeholder.
>
> Sau khi đích được chủ dự án xác nhận, bootstrap bằng credential pilot, đọc lại tài nguyên và lặp lại một lần. Báo danh sách đích thực tế, kết quả lần hai, cảnh báo chưa giải quyết và trạng thái sẵn sàng. Nếu thiếu quyền, nêu đúng thao tác bị chặn và tiếp tục phần local. Không thử namespace mặc định để vượt lỗi quyền.

## Prompt 2 · Hiển thị đúng dữ liệu trong database

> Đầu vào là cấu hình pilot từ chặng 1. Kiểm tra backend/src/routes/admin.routes.ts, mentors.routes.ts, frontend/src/pages/AuthPage.tsx, LandingPage.tsx, components/FeaturedMentors.tsx và lib/media.ts. Tìm cả đường chạy đọc dữ liệu có thể tự tạo bản ghi. Theo dấu dữ liệu của từng số liệu, đánh giá, hồ sơ, ảnh và tài khoản đăng nhập nhanh. Trong pilot, dashboard rỗng không được sinh nội dung mẫu. Welcome hiển thị đúng số liệu API, phân biệt chưa có đánh giá, không có Mentor, đang tải và lỗi kết nối. Ảnh thay thế của người thật dùng avatar trung tính hoặc chữ cái tên.
>
> Kiểm tra ba tình huống trên đích thử: database rỗng, một Mentor đã duyệt và API lỗi. Đối chiếu số liệu hiển thị với API. Báo đường dẫn đã sửa, nguồn của số liệu và kết quả từng tình huống. Giữ các danh mục cố định hợp lệ như mã ngành và lĩnh vực SOS.

## Prompt 3 · Tạo Admin và tiếp nhận người dùng thật

> Tận dụng kiểu dữ liệu tài khoản, hashPassword, middleware phân quyền và luồng duyệt hồ sơ hiện có. Tạo lệnh vận hành khởi tạo một Admin đầu tiên trên đúng [tenant]/[namespace]. Nhận mật khẩu qua secret hoặc nhập kín. Kiểm tra định danh trước khi ghi, xử lý xung đột và chạy lặp an toàn, kể cả khi ghi thành công nhưng client mất kết nối. Không thêm API cấp Admin công khai. Đối chiếu quy tắc mã SV với nhóm thử. Đăng ký bằng form phải cho ra MEMBER ngay cả khi client gửi thêm trường role.
>
> Sau khi người giữ tài khoản sẵn sàng, chạy lệnh bằng cấu hình riêng, bàn giao quyền qua kênh kín. Hướng dẫn hai người thử tự nhập hồ sơ. Một người nộp hồ sơ Mentor, Admin duyệt, người còn lại tìm Mentor từ giao diện. Báo vai trò quan sát được trước/sau phê duyệt và kết quả chạy lại công cụ. Chỉ ghi kết quả đã quan sát, không ghi mật khẩu hoặc dữ liệu cá nhân.

## Prompt 4 · Nghiệm thu và quyết định mở nhóm nhỏ

> Dùng bộ ca trong 02-quy-trinh.md và danh sách chức năng thực sự sẽ bật. Chạy build và unit test, sau đó kiểm tra bằng phiên Mentor và Mentee độc lập trên [URL pilot]. Đặt lịch, xác nhận, gửi một tin thử, tải lại hai phía. Kiểm tra trạng thái sau restart và quyền của tài khoản thứ ba đối với phòng chat. Đối chiếu vị trí lưu bản ghi và nơi nhận thông báo. Chỉ kích hoạt tác vụ gửi ra ngoài trong nhóm thử được phép.
>
> Bàn giao bảng gồm thao tác, kết quả mong đợi, quan sát thực tế, đạt/chưa đạt/chưa chạy và lỗi còn lại. Ghi thời gian thực tế so với từng mốc 120 phút. Nếu mọi ca thuộc phạm vi đạt, báo có thể mở pilot cho nhóm đã chọn. Nếu còn lỗi, ghi bước tái hiện, chức năng bị ảnh hưởng và thao tác quay lui theo runbook. Chờ chủ dự án quyết định mở truy cập.
