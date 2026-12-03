# 🌿 Unimentor — Next-Gen AI Mentorship Platform (VIC Hackathon MVP)

**Unimentor** là nền tảng kết nối **Cố vấn (Mentor) – Học viên (Mentee) 1–1 thế hệ mới dành cho sinh viên**, xây dựng trực tiếp trên hệ sinh thái **SynapseOne (Tier-1 PaaS)** thông qua SDK chính thức `@synapseone/sdk`.

Dự án giải quyết 4 bài toán trọng tâm của sinh viên bằng 4 tính năng cốt lõi vận hành trên **dữ liệu thật – đọc/ghi trực tiếp 100%** qua SynapseOne:
1. **Mentor AI Twin 24/7 & AI Matching:** Giải đáp câu hỏi học thuật 24/7 dựa trên CV/ghi chú/FAQ riêng của từng Cố vấn (RAG Vector Search) và đề xuất Top 3 Cố vấn phù hợp nhất kèm 3 câu hỏi mẫu từ nhu cầu ngôn ngữ tự nhiên.
2. **Điều động hỗ trợ khẩn cấp SOS 20 phút:** Khi Học viên gửi yêu cầu, hệ thống điều động và cảnh báo khẩn cấp tới các Cố vấn trực tuyến trong **20 phút** qua **SynapseStream** & **SynapseNotifications** để tiếp nhận nhanh nhất; chống tiếp nhận trùng bằng **Synapse Faststore Distributed Lock** + **SynapseBase `ifVersion`**. Nếu hết 20 phút chưa có Cố vấn nhận, yêu cầu tự động lui về **hàng chờ (`WAITING`)** để tiếp tục đợi (có thể điều động khẩn cấp lại bất cứ lúc nào).
3. **Đồng bộ lịch hẹn 1–1 Mentor ↔ Mentee, Chat PDF/ảnh & Auto-Roadmap:** Cố vấn chọn lịch bận kiểu Google Calendar (7 ngày × 9 khung giờ); Học viên xem khung giờ trống và theo dõi lịch hẹn đã đặt trên lưới tuần đồng bộ thời gian thực qua SSE. Toàn bộ CV & tài liệu học tập chuẩn hóa định dạng **PDF (.pdf)** trên **SynapseOCS**. Khi hoàn tất buổi cố vấn (`COMPLETED`), **SynapseInference** tự động trích xuất Checklist có hạn chót, đồng thời **SynapseQueue + SynapseFlow + SynapseNotifications** hẹn lịch nhắc tiến độ tự động và mở biểu mẫu đánh giá 1–5 sao.
4. **Cây gia phả tri thức (Mentorship Knowledge Graph):** Sơ đồ mạng lưới tương tác trực quan hóa sự lan tỏa tri thức qua các thế hệ `F0 → F1 → F2 → F3` đọc trực tiếp từ **SynapseBase Property Graph**.

---

## 1. Bảng ánh xạ dịch vụ SynapseOne (Tính năng A → E)

Toàn bộ API được gọi qua Gateway công khai `https://api.synapseone.space` thông qua `@synapseone/sdk`:

| Nhóm tính năng | Dịch vụ SynapseOne sử dụng | Endpoint chính | Lý do chọn & Vai trò kiến trúc |
|---|---|---|---|
| **Hạ tầng & Xác thực kết nối** | **Synapse Gateway** & **Synapse IAM** | `GET /health`, `GET /ready`, `GET /v1/auth/verify` | Xác thực `X-API-Key` / Bearer JWT của ứng dụng Tier-2 và hiển thị trạng thái trực tiếp 13 upstream SynapseOne ngay trên giao diện. |
| **A. Xác thực, Chuẩn hóa SV & Phê duyệt Mentor** | **SynapseBase**, **Synapse Faststore**, **SynapseOCS**, **SynapseFlow (Human Tasks)**, **SynapseNotifications** | `/v1/base/collections/unimentor_users/*`, `/v1/faststore/keys/unimentor:session:*`, `/v1/ocs/buckets/unimentor-files/*`, `/v1/human-tasks`, `/v1/notifications` | Lưu hồ sơ chuẩn hóa mã SV (`K15–K26` + 7 ngành `IT, GT, DA, EF, EL, DM, CE`) trong SynapseBase; thu hồi phiên đăng nhập tức thì bằng Faststore TTL; lưu CV/tài liệu trên SynapseOCS; ghi vết phê duyệt Quản trị bằng Human Tasks và gửi thông báo kết quả. |
| **B. AI Matching & Mentor AI Twin 24/7** | **SynapseInference** (`embeddings`, `chat/completions`, `decision/route`), **SynapseBase Vector Search**, **SynapseSearch Hybrid**, **Synapse Faststore** | `/v1/inference/embeddings`, `/v1/base/collections/*/vector-search`, `/v1/search`, `/v1/inference/chat/completions`, `/v1/inference/decision/route` | Nhúng ngữ nghĩa hồ sơ & từng khối tri thức CV/ghi chú; kết hợp Vector Search + Hybrid Search + LLM Rerank trả Top 3 Cố vấn kèm lý do khớp và 3 câu hỏi mẫu; vận hành RAG cho AI Twin 24/7 và dùng `Decision-2.0` phát hiện vấn đề chuyên sâu để gợi ý **Đặt lịch gặp Mentor thật**. |
| **C. Điều động SOS 20 phút & Hàng chờ** | **Synapse Faststore** (Distributed Locks + Presence TTL), **SynapseStream**, **SynapseBase**, **SynapseOCS**, **SynapseNotifications** | `/v1/faststore/locks/:name/acquire`, `/v1/faststore/keys/unimentor:presence:mentor:*`, `/v1/stream/topics/unimentor-sos-events/*`, `/v1/base/collections/unimentor_sos_tickets/*` | Điều động & cảnh báo khẩn cấp trong 20 phút tới Cố vấn trực tuyến; khóa phân tán Faststore (`waitMs: 0`) + `ifVersion` chống nhận trùng; tự động chuyển về hàng chờ (`WAITING`) nếu hết 20 phút chưa có người nhận. |
| **D. Lịch tuần 1–1, Chat Realtime & Auto-Roadmap** | **SynapseBase**, **Synapse Faststore**, **SynapseStream**, **SynapseOCS**, **SynapseInference**, **SynapseQueue**, **SynapseFlow**, **SynapseNotifications** | `/v1/faststore/locks/unimentor-slot-book-*`, `/v1/stream/topics/unimentor-chat-events/*`, `/v1/ocs/buckets/unimentor-files/*`, `/v1/queue/queues/unimentor-roadmap-reminders/*`, `/v1/workflows/*` | Khóa khung giờ chống đặt trùng; lưu tệp đính kèm trên OCS; truyền tin realtime qua SynapseStream; khi hoàn tất buổi cố vấn (`COMPLETED`), AI trích xuất Checklist lộ trình có hạn chót, lập lịch nhắc tiến độ qua SynapseQueue (`delaySeconds`) + kích hoạt SynapseFlow workflow. |
| **E. Cây gia phả tri thức (Knowledge Graph)** | **SynapseBase Property Graph** | `/v1/base/collections/unimentor_graph/graph/{nodes,edges,query,stats}` | Lưu nút sinh viên/Cố vấn và cạnh có hướng `MENTORED` trực tiếp trên Property Graph của SynapseBase, tự động tính thế hệ lan tỏa `F0 → F1 → F2 → F3` và cập nhật cạnh mới ngay sau mỗi phiên 1–1 hoặc SOS hoàn tất. |

---

## 2. Kiến trúc thư mục

```text
vic-hackathon/
├── package.json                 # Script hợp nhất: install:all, seed, dev, build, test
├── .env.example                 # Mẫu cấu hình kết nối SynapseOne
├── .env                         # Biến môi trường thực tế (điền SYNAPSEONE_API_KEY tại đây)
├── backend/                      # Backend Express + TypeScript + @synapseone/sdk
│   ├── src/
│   │   ├── config/              # env.ts, constants.ts (7 ngành, regex MSV, mapping dịch vụ)
│   │   ├── synapse/             # client.ts, bootstrap.ts, helpers.ts, realtime.ts, notifications.ts, workers.ts
│   │   ├── services/            # ai.service.ts, graph.service.ts, schedule.service.ts
│   │   ├── middleware/          # auth.ts (JWT + Faststore Session + RBAC guard)
│   │   ├── routes/              # auth, mentors, admin, sos, bookings, roadmaps, graph, files, system
│   │   └── scripts/seed.ts      # Kịch bản khởi tạo dữ liệu mẫu lên SynapseOne
│   └── tests/
│       ├── unit.test.ts                 # Kiểm thử đơn vị (MSSV, mật khẩu/JWT, chunking, lịch tuần)
│       ├── synapse.integration.test.ts  # Kiểm định trực tiếp toàn bộ 9 nhóm dịch vụ SynapseOne
│       └── api.e2e.test.ts              # Kiểm định End-to-End luồng HTTP API (A → E + SOS Race Lock)
└── frontend/                      # Frontend React 19 + Vite + TypeScript + Tailwind CSS
    └── src/
        ├── context/             # AuthContext.tsx (Auth + SSE Stream + Toast + Presence heartbeat)
        ├── components/          # Layout, MentorCard, TiltCard, WeeklyCalendarGrid, SynapseStatusModal, admin/*
        └── pages/               # Landing, Auth, Explore, MentorDetail, Sos, Sessions, Roadmaps,
                                 # KnowledgeGraph, BecomeMentor, Admin
```

---

## 3. Hướng dẫn chạy nhanh (< 5 phút)

### Yêu cầu môi trường
- **Node.js >= 20** (khuyến nghị Node 22/24) và **npm**.
- Một **SynapseOne API Key** (hoặc tài khoản SynapseOne) có quyền truy cập Gateway `https://api.synapseone.space`.

### Bước 1: Điền `.env` kết nối SynapseOne
Mở tệp `.env` ở thư mục gốc (hoặc sao chép từ `.env.example`) và điền `SYNAPSEONE_API_KEY`:

```env
SYNAPSEONE_BASE_URL=https://api.synapseone.space
SYNAPSEONE_API_KEY=<dán_api_key_synapseone_của_bạn_tại_đây>
SYNAPSEONE_OCS_BUCKET=unimentor-files

PORT=4200
JWT_SECRET=unimentor_hackathon_jwt_secret_2026
CLIENT_URL=http://localhost:5175
ROADMAP_REMINDER_DELAY_SECONDS=45
```

> **Ghi chú:** Nếu sử dụng tài khoản đăng nhập thay vì API Key, hãy để trống `SYNAPSEONE_API_KEY` và điền `SYNAPSEONE_EMAIL`, `SYNAPSEONE_PASSWORD`, `SYNAPSEONE_ORG_SLUG`.

### Bước 2: Cài đặt thư viện
```bash
npm run install:all
```

### Bước 3: Khởi tạo dữ liệu mẫu lên SynapseOne
Lệnh này tự động tạo toàn bộ 13 collections trên **SynapseBase**, bucket **SynapseOCS**, 4 topic **SynapseStream**, queue **SynapseQueue**, nhúng vector AI Twin cho các Cố vấn và dựng **Cây gia phả tri thức 4 thế hệ**:
```bash
npm run seed
```

### Bước 4: Khởi chạy toàn hệ thống (Backend + Frontend)
```bash
npm run dev
```
- **Giao diện Web:** http://localhost:5175
- **API Backend:** http://localhost:4200/api/system/status

Trong môi trường phát triển, Vite chuyển các yêu cầu `/api` từ cổng 5175 sang Express ở cổng 4200, bao gồm kết nối realtime SSE.

Để chạy bản build, dùng `npm run build` rồi `npm start` từ thư mục gốc. Express phục vụ API và giao diện đã build từ `frontend/dist` trên cổng 4200. Có thể mở trực tiếp các đường dẫn frontend như `/sessions` trên cùng địa chỉ.

---

## 4. Kiểm thử tự động (Unit · SynapseOne · End-to-End)

Hệ thống tích hợp bộ kiểm thử sử dụng `node:test` gốc của Node.js (không cần cài thêm framework ngoài):

```bash
# Xuất bộ tài liệu dự án chuẩn định dạng PDF vào thư mục docs/
npm run docs:pdf

# Chạy toàn bộ 3 bộ kiểm thử (yêu cầu server đang chạy cho api.e2e.test.ts)
npm test

# Chạy riêng từng lớp kiểm thử:
npm run test:unit      # Kiểm thử logic cốt lõi (MSSV, bảo mật, lịch tuần 63 ô) — không cần mạng
npm run test:synapse   # Kiểm định trực tiếp 9 dịch vụ SynapseOne (Base, Faststore Lock, OCS, Stream, Queue, Graph, Inference, Notifications, Flow)
npm run test:e2e       # Kiểm định End-to-End API Unimentor (Auth/Revocation, RBAC, AI Matching, AI Twin, SOS Race Condition 200 vs 409, Graph)
```

Mọi dữ liệu tạm sinh ra trong quá trình kiểm thử đều được tự động dọn dẹp (`after` hook) để không làm ảnh hưởng dữ liệu trình diễn.

---

## 5. Tài khoản mẫu sẵn có

| Vai trò | Họ tên & MSSV | Email | Mật khẩu |
|---|---|---|---|
| **ADMIN** | Nguyễn Quản Trị (`20IT001`) | `admin@unimentor.edu.vn` | `Unimentor@2026` |
| **MENTOR (Tiêu biểu)** | Nguyễn Minh Anh (`22IT105` · CNPM) | `minhanh.mentor@unimentor.vn` | `Unimentor@2026` |
| **MENTOR (F0)** | Trần Minh Khôi (`20IT102` · CNPM) | `khoi.mentor@unimentor.edu.vn` | `Mentor@123` |
| **MENTOR (F1)** | Lê Ngọc Hân (`21DA205` · Digital Art) | `han.mentor@unimentor.edu.vn` | `Mentor@123` |
| **MENTOR (F1)** | Phạm Hoàng Nam (`21GT314` · Game Tech) | `nam.mentor@unimentor.edu.vn` | `Mentor@123` |
| **MENTOR (F2)** | Võ Thảo Vy (`22DM418` · Marketing) | `vy.mentor@unimentor.edu.vn` | `Mentor@123` |
| **MENTOR (F2)** | Đặng Quốc Bảo (`22CE509` · KTMT) | `bao.mentor@unimentor.edu.vn` | `Mentor@123` |
| **MENTEE** | Nguyễn Minh Anh (`24IT108` · CNPM) | `mentee@unimentor.edu.vn` | `Student@123` |
| **Chờ duyệt Admin** | Huỳnh Tấn Phát (`22EL306` · E-Logistics) | `phat.applicant@unimentor.edu.vn` | `Student@123` |
