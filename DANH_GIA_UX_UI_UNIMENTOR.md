# Đánh giá UX/UI và đề xuất thiết kế lại Unimentor

**Ngày đánh giá** 03/12/2026

**Phạm vi** Unimentor trên Cốc Cốc, phiên Mentee, giao diện desktop và viewport mobile mô phỏng rộng 400 px. Đánh giá dựa trên thao tác thực tế, ảnh giao diện, cây trợ năng và đối chiếu mã nguồn. Các nhận xét về vai Mentor và Admin bên dưới là hướng thiết kế cần xác minh ở vòng riêng.

## 1. Nhận định

**Nên remake hệ thống giao diện và cách tổ chức các màn của Mentee.** Unimentor đã có đủ chức năng để tạo một hành trình rõ ràng cho sinh viên, từ tìm người hướng dẫn đến học tiếp sau buổi hẹn. Giao diện hiện trải các chức năng đó thành nhiều khối cùng độ nổi. Người mới phải tự hiểu khi nào nên hỏi AI, đặt lịch hay gửi SOS. Chỉnh màu và bo góc sẽ chỉ giải quyết phần nhìn. Giá trị lớn nhất đến từ việc sắp xếp lại điều hướng, thống nhất trạng thái và rút ngắn các bước.

Màu xanh thông và ảnh chân dung Mentor tạo nhận diện tốt. Ô mô tả nhu cầu có ví dụ dễ bắt đầu, hồ sơ có thông tin chuyên môn, và từ một buổi hẹn đã xác nhận có thể vào thẳng phòng chat. Lộ trình có mô tả đầu việc, hạn hoàn thành và tiến độ cụ thể. Đây là những phần đáng giữ trong bản thiết kế mới.

Hướng đề xuất là một **không gian cố vấn dành cho sinh viên**, với ba lựa chọn dễ hiểu từ đầu:

- **Tìm Mentor** khi cần chọn người phù hợp và xem lịch.
- **Hỏi AI của Mentor** khi muốn tìm hiểu trước hoặc hỏi một câu theo tài liệu của người đó.
- **SOS** khi cần được cố vấn trực tiếp sớm, với thời gian điều động và tình trạng hàng chờ hiển thị rõ.

## 2. Kết quả kiểm thử trên Cốc Cốc

| Luồng | Kết quả quan sát |
| --- | --- |
| Tìm Mentor | Nhập nhu cầu về React, TypeScript và CV thực tập. AI trả về 3 Mentor kèm lý do. Bộ lọc Công nghệ game thu hẹp từ 6 hồ sơ còn 1. |
| AI Twin | Bấm câu hỏi gợi ý mở đúng AI của Trần Minh Khôi. Nhận được câu trả lời có trích dẫn. |
| Lịch hẹn | Mở lưới tuần, chuyển sang tuần sau, chọn ô trống và thấy form nhận đúng ngày giờ. Khi mục tiêu còn trống, trình duyệt đưa focus vào ô cần điền. Tạo lịch QA ngày 04/12/2026 lúc 21:00–22:00 với Trần Minh Khôi. Lịch xuất hiện trong lưới và danh sách ở trạng thái Chờ duyệt. |
| Chat 1–1 | Chat của lịch QA đang chờ xác nhận được khóa. Gửi một tin nhắn QA trong buổi demo đã xác nhận, rồi mở lại ở tab khác và thấy tin nhắn đã lưu. |
| SOS | Tạo ticket QA thành công. Lúc xem được ticket, bộ đếm hiển thị 18:20 và giao diện báo đã gửi cảnh báo tới 6 cố vấn. Chuyển ticket sang hàng chờ bằng nút trên màn hình thành công. |
| Lộ trình | Checklist BFS tăng từ 3/5 lên 4/5 khi đánh dấu bằng chuột. Hoàn nguyên và xác nhận tiến độ trở lại 3/5. |
| Cây tri thức | Đồ thị tải được. Thử phóng to lên 115%, chọn bộ lọc IT và xem hồ sơ cùng các liên kết cố vấn. |
| Thông báo | Mở được bảng thông báo và thấy các mục về lịch hẹn, SOS và nhắc lộ trình. Một số mục về lịch 21/12 lúc 08:00 có nội dung gần trùng ở các thời điểm khác nhau. Cần đối chiếu mã sự kiện trước khi kết luận gửi trùng. |
| Form đánh giá và đăng ký Mentor | Mở được cả hai form. Đã xem các lựa chọn sao, ô nhận xét và yêu cầu tệp PDF. |

**Chưa xác minh** Mentor nhận SOS, tự chuyển hàng chờ sau đủ 20 phút, phía Mentor xác nhận hoặc hoàn tất lịch mới, Auto-Roadmap tự sinh từ lịch QA, chuyển sự kiện giữa hai phiên đăng nhập, tải tệp, gửi đánh giá và Admin duyệt hồ sơ. Kết quả mobile đến từ trình duyệt mô phỏng. Checklist đã hoàn nguyên. Lịch, tin nhắn và ticket QA đã được tạo trên môi trường dùng để kiểm thử.

## 3. Các vấn đề cần sửa

### P1 · SOS cần xác nhận đã nhận yêu cầu sớm

Sau khi gửi, màn hình duy trì trạng thái “Đang điều động khẩn cấp tới Cố vấn…” trong lúc chờ. Khi ticket hiện ra trong lần thử, bộ đếm còn 18:20. Thời gian này lấy từ giá trị nhìn thấy trên giao diện. Mã tạo ticket hiện chờ hàm gửi thông báo trước khi lưu ticket và trả phản hồi.

Đề xuất lưu ticket trước, phản hồi ngay với mã yêu cầu và hiển thị riêng trạng thái thông báo. Tách rõ hai bộ đếm **thời gian điều động** và **thời gian trao đổi sau khi Mentor nhận**. Nếu chưa có ai online, hiển thị tình trạng đó cùng lựa chọn tiếp tục đợi. Khi lỗi mạng, giữ phần mô tả đã nhập và cho phép thử lại theo cơ chế tránh tạo trùng. Xác minh lại trên hai tài khoản và với kết nối chậm. [API SOS](backend/src/routes/sos.routes.ts#L136) · [Màn SOS](frontend/src/pages/SosPage.tsx)

### P1 · Một số thao tác chính thiếu hỗ trợ bàn phím

- Checklist đổi trạng thái được bằng chuột. Cây trợ năng chỉ thấy nội dung và biểu tượng vì mã gắn sự kiện click lên thẻ `div`. Dùng checkbox có nhãn bằng tên đầu việc, công bố trạng thái đã chọn và hiển thị phản hồi khi lưu thất bại. [Checklist](frontend/src/pages/RoadmapsPage.tsx#L170)
- Hộp thoại lịch tuần và đánh giá vẫn mở khi bấm `Escape` trong lần thử. Nút đóng và các nút sao hiện dưới dạng nút không tên trong cây trợ năng. Dùng hộp thoại có tên, đưa focus vào lúc mở, trả focus về nút gọi khi đóng, và dùng nhóm radio có nhãn “1 sao” đến “5 sao”. [Hộp thoại lịch](frontend/src/pages/MentorDetailPage.tsx#L969) · [Biểu mẫu đánh giá](frontend/src/pages/SessionsPage.tsx#L769)
- Thẻ ticket SOS có dòng “Mở phòng trao đổi” và gắn click lên vùng chứa. Dùng nút hoặc liên kết có tên, trạng thái focus rõ và thao tác được bằng Enter. [Danh sách SOS](frontend/src/pages/SosPage.tsx#L430)
- Nút thông báo được đọc là số “18” trong phiên thử. Đặt tên “Thông báo” và công bố số chưa đọc cùng nhãn. Dùng nhãn hiển thị cho các ô tìm kiếm, thay cho cách chỉ dựa vào placeholder. [Thanh điều hướng](frontend/src/components/Layout.tsx) · [Ô tìm Mentor](frontend/src/pages/ExplorePage.tsx#L205)

### P1 · Điều hướng mobile giấu các đích chính

Ở 400 px, thanh điều hướng desktop được ẩn. Lịch hẹn, Lộ trình và Cây tri thức chuyển vào menu avatar. SOS có lối vào ở trang Tìm Mentor nhưng thiếu mục tương ứng trong menu đó. Người đang ở sâu trong phòng chat hoặc lộ trình phải nhớ đường về.

Cho hiện một điều hướng mobile cố định hoặc menu có chữ “Điều hướng”. Ưu tiên Tìm Mentor, Lịch hẹn, Lộ trình và SOS. Đưa Cây tri thức và Trang giới thiệu vào mục mở rộng. Giữ avatar cho hồ sơ và đăng xuất. Thể hiện mục hiện tại bằng chữ, biểu tượng và trạng thái chọn. [Thanh điều hướng](frontend/src/components/Layout.tsx#L101)

### P1 · Nút hành động chính thiếu tương phản

Nút “Tìm Top 3 Mentor” dùng chữ trắng trên nền hồng `#FF69B4`. Tính theo hai màu trong mã, tỷ lệ là **2,65:1**, thấp hơn mục tiêu **4,5:1** cho chữ thông thường. Màu hồng cũng xuất hiện ở nhiều nhãn và hiệu ứng sáng, nên những phần có cùng màu dễ cạnh tranh với hành động chính. Trên màn Lộ trình, phần chữ xám của các đầu việc đã xong khó đọc bằng mắt trong ảnh chụp. Dùng xanh thông cho nút chính, dùng hồng ở nhãn hoặc chi tiết nhận diện, rồi đo lại cả trạng thái thường, hover và focus. [Nút tìm Mentor](frontend/src/pages/ExplorePage.tsx#L212) · [Kiểu chữ trên checklist](frontend/src/pages/RoadmapsPage.tsx#L195)

### P2 · Trang Tìm Mentor có nhiều điểm bắt đầu

Hero đã cho thấy giá trị AI, nhưng khối lịch hẹn lớn nằm trước danh sách Mentor, còn tìm kiếm từ khóa xuất hiện trong cả bộ lọc và thanh kết quả. Người muốn duyệt hồ sơ phải đi qua nhiều nội dung. Trên màn hẹp, nhóm lọc dài đẩy kết quả xuống sâu hơn. Rút gọn đầu trang, phân biệt “Mô tả nhu cầu” với “Tìm theo tên hoặc kỹ năng”, dùng một ô từ khóa và gom bộ lọc mobile vào nút “Bộ lọc”. Giữ lịch gần nhất dưới dạng một dòng có liên kết, hoặc chuyển vào mục Lịch hẹn. [Trang Tìm Mentor](frontend/src/pages/ExplorePage.tsx)

Thẻ đề xuất nên ưu tiên tên, chuyên môn liên quan và lý do phù hợp. Mã giao diện hiện giới hạn hiển thị ở **2 câu hỏi gợi ý mỗi thẻ**, dù luồng được mô tả với 3 câu. Chọn một quy ước trong sản phẩm và tài liệu. Nếu giữ điểm khớp, giải thích ý nghĩa của điểm ngay trên giao diện. [Câu hỏi gợi ý](frontend/src/pages/ExplorePage.tsx#L400)

### P2 · Hồ sơ Mentor và AI Twin cần chia phần rõ hơn

- Thẻ Trần Minh Khôi ghi 11 đánh giá, còn tiêu đề khu vực nhận xét trên hồ sơ ghi 0. Mã dùng tổng điểm đánh giá hồ sơ và số nhận xét tải được ở hai nơi. Nếu dữ liệu phân biệt lượt chấm sao và nhận xét, ghi hai nhãn riêng. Kiểm tra lại nguồn thống kê nếu sản phẩm dự kiến hiển thị cùng một đại lượng. [Khu đánh giá](frontend/src/pages/MentorDetailPage.tsx#L591)
- Hội thoại đang in nội dung nguyên văn nên có thể thấy ký hiệu Markdown như `**`. Hiển thị có định dạng cho danh sách, đoạn mã và tiêu đề. Cho phép mở phần trích dẫn bằng nút “Xem nguồn” với tên tài liệu dễ đọc, rồi hiển thị đoạn trích trong giao diện. [Hiển thị hội thoại và trích dẫn](frontend/src/pages/MentorDetailPage.tsx#L484)
- Đưa hồ sơ, lịch trống và AI vào các phần có tên rõ. Khi người dùng đến từ một câu hỏi gợi ý, mở đúng phần AI và làm rõ câu hỏi đã được gửi. Giữ đường dẫn sang đặt lịch trong phần AI để người dùng chuyển tiếp thuận tiện.

### P2 · Lịch hẹn và thông báo cần thống nhất cách gọi

Trang tìm dùng “Đã đồng bộ”, màn lịch có “Chờ duyệt” và phần chat có “Đang chờ Mentor xác nhận”. Chọn một bộ nhãn theo hành động người dùng cần hiểu, ví dụ **Chờ Mentor xác nhận**, **Đã xác nhận**, **Hoàn thành**, **Đã từ chối**. Mỗi trạng thái nên có mô tả bước kế tiếp. Với giờ trống, phần tóm tắt trước khi gửi cần cho thấy ngày, giờ, hình thức, Mentor và mục tiêu.

Dùng danh sách lịch theo ngày làm mặc định trên mobile, lưới tuần là chế độ chuyển thêm. Trên desktop, có thể đặt danh sách và chi tiết cạnh nhau. Thông báo nên dẫn thẳng đến đúng lịch, SOS hoặc checklist. Thông báo cũ có nội dung “15 phút” trong khi phiên bản hiện tại ghi “20 phút”. Khi cần giữ lịch sử, kèm ngày và bối cảnh để người dùng hiểu thông tin thuộc phiên nào. [Màn Lịch hẹn](frontend/src/pages/SessionsPage.tsx) · [Bảng thông báo](frontend/src/components/Layout.tsx)

### P2 · Lộ trình, đồ thị và hồ sơ đăng ký cần hướng người dùng tới bước kế tiếp

- **Lộ trình** có nội dung tốt và thanh tiến độ dễ nhận ra. Đưa việc chưa xong và hạn gần lên đầu, cho thu gọn việc đã hoàn thành và đổi nhãn “HIGH/MEDIUM” thành tiếng Việt. Đưa mã SynapseFlow vào chi tiết kỹ thuật, để khu vực chính dành chỗ cho hạn hoàn thành và trạng thái nhắc. [Màn Lộ trình](frontend/src/pages/RoadmapsPage.tsx)
- **Cây tri thức** có bản sắc riêng và cho thấy quan hệ cố vấn. Giữ zoom, chú giải và thông tin khi chọn nút. Bổ sung danh sách quan hệ có thể dùng bằng bàn phím và xem trên màn nhỏ. Dùng tên ngành trong bộ lọc, kèm mã ngành khi hữu ích. [Cây tri thức](frontend/src/pages/KnowledgeGraphPage.tsx)
- **Đăng ký Mentor** có phần kỹ năng, kinh nghiệm và tri thức AI dồn vào cùng một form. Gom thành ba nhóm có tiêu đề rõ. Nói cụ thể trường bắt buộc, PDF tối đa 8 MB, ghi chú và PDF có thể dùng như thế nào, và admin sẽ làm gì sau khi nhận hồ sơ. Giữ dữ liệu đã nhập khi lỗi gửi. [Form đăng ký Mentor](frontend/src/pages/BecomeMentorPage.tsx)

## 4. Hướng remake

### Cấu trúc theo việc sinh viên cần làm

| Màn | Hành động chính | Bố cục đề xuất |
| --- | --- | --- |
| Trang giới thiệu | Bắt đầu tìm Mentor hoặc đăng nhập | Giải thích ngắn hành trình tìm Mentor, đặt lịch và nhận lộ trình. Dùng ảnh sinh viên hoặc ảnh buổi cố vấn làm điểm nhấn. |
| Trang chính sau đăng nhập | Tìm Mentor | Ô mô tả nhu cầu ngay đầu trang, một hàng lịch gần nhất, bộ lọc gọn và danh sách hồ sơ. Dành một vị trí dễ thấy cho SOS. |
| Hồ sơ Mentor | Chọn giờ hoặc hỏi AI | Hiển thị chuyên môn, đánh giá và lịch gần nhất ở trên. Các phần Hồ sơ, Lịch trống và Hỏi AI có nhãn cố định. |
| Lịch hẹn và chat | Mở hoặc quản lý buổi hẹn | Danh sách buổi sắp tới, trạng thái và chi tiết. Chat mở trong đúng buổi. Khi hoàn tất, hiện hai hành động “Xem lộ trình” và “Đánh giá”. |
| SOS | Gửi và theo dõi yêu cầu | Form ngắn khi bắt đầu. Khi đã có ticket, ưu tiên trạng thái, bộ đếm, người tiếp nhận và các bước tiếp theo. |
| Lộ trình | Xem việc cần làm tiếp | Hiện tiến độ, việc gần hạn và checklist trước. Dùng lịch sử nhắc và liên kết buổi hẹn làm thông tin phụ. |
| Cây tri thức | Xem quan hệ cố vấn | Đồ thị và danh sách quan hệ dùng chung bộ lọc, chọn thành viên và nội dung chi tiết. |
| Đăng ký Mentor | Nộp hồ sơ đủ thông tin | Nhóm trường theo hồ sơ, kinh nghiệm và tài liệu. Có trạng thái đang duyệt và thông tin cần bổ sung. |

Khi mở rộng remake sang vai Mentor, màn mặc định nên ưu tiên việc đang chờ, lịch tuần và yêu cầu SOS có thể nhận. Với Admin, ưu tiên hàng hồ sơ cần duyệt, trạng thái và lý do xử lý. Cần quan sát phiên thật của hai vai này trước khi chốt chi tiết.

### Quy tắc thị giác và tương tác

- **Màu.** Giữ xanh thông `#0A5C36` cho nút chính, mực `#08211B` cho chữ, nền `#F5F8F7` và trắng cho bề mặt. Dùng hồng nhạt `#FCE7F1` với chữ hồng đậm `#94234E` ở điểm nhấn. Nút xanh với chữ trắng đạt khoảng 8,09:1 theo cặp màu đề xuất. SOS có màu cảnh báo riêng kèm nhãn trạng thái.
- **Chữ.** Giữ Be Vietnam Pro để hỗ trợ tiếng Việt. Đặt cỡ mục tiêu 16 px cho nội dung chính, 14 px cho dữ liệu phụ và cỡ tiêu đề theo cấp. Ưu tiên dùng monospace cho giờ, bộ đếm và mã kỹ thuật khi cần căn hàng.
- **Bố cục.** Thống nhất khoảng cách theo các bước 4, 8, 16, 24 và 32 px. Dùng bề mặt trung tính và viền nhẹ cho nội dung thường. Chỉ dùng ảnh lớn hoặc gradient khi cần tạo điểm nhấn. Nhóm các hành động theo độ ưu tiên người dùng nhìn thấy.
- **Thành phần dùng chung.** Chuẩn hóa nút, nhãn trạng thái, trường nhập, bộ lọc, thẻ Mentor, mục lịch, hộp thoại, thông báo, checklist và khối trích dẫn. Với mỗi thành phần, thiết kế đủ trạng thái đang tải, rỗng, lỗi, thành công, vô hiệu hóa và focus.
- **Chuyển động.** Ưu tiên phản hồi trực quan khi mở hộp thoại, đổi trạng thái hoặc lưu thành công. Tôn trọng chế độ giảm chuyển động của hệ điều hành.

## 5. Thứ tự triển khai và tiêu chí nghiệm thu

1. **Dựng khung giao diện.** Làm điều hướng desktop/mobile, bảng màu có tương phản, nhãn trạng thái, hộp thoại và trường nhập dùng chung. Kiểm tra các màn chính ở 360, 400, 768 và 1280 px.
2. **Remake luồng chính.** Làm theo thứ tự Tìm Mentor → Hồ sơ và AI Twin → Đặt lịch → Chat → Lộ trình. Bản thử đạt khi Mentee tìm được người phù hợp, chọn một giờ, thấy trạng thái lịch và truy cập đúng hội thoại hoặc checklist từ liên kết trực tiếp.
3. **Làm lại SOS cùng luồng phản hồi backend.** Xác minh tạo ticket, theo dõi điều động, chuyển hàng chờ, điều động lại, Mentor tiếp nhận và kết thúc. Kiểm tra bằng hai phiên đăng nhập và mạng chậm, bao gồm việc gửi lại mà chỉ có một ticket.
4. **Hoàn thiện các màn còn lại.** Làm thông báo, Cây tri thức, đăng ký Mentor và các bề mặt của Mentor/Admin. Thử tiếp từ chính lịch và ticket QA hoặc dùng dữ liệu QA mới có kiểm soát.

**Điều kiện bàn giao giao diện** chữ thông thường đạt tương phản tối thiểu 4,5:1, tên và trạng thái điều khiển đọc được bằng công nghệ hỗ trợ, luồng chính thao tác được bằng Tab/Enter/Space, hộp thoại đóng được bằng Escape và trả focus về đúng nơi. Màn nhỏ cần đọc được nội dung và dùng được lịch, chat, SOS mà không phải kéo ngang cả trang. Mọi thao tác ghi cần phản hồi rõ và giữ dữ liệu nhập khi lỗi có thể thử lại.
