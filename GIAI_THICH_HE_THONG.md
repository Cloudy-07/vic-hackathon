# 📚 CẨM NANG KIẾN TRÚC & GIẢI THÍCH TOÀN BỘ HỆ THỐNG UNIMENTOR

Tài liệu này trình bày chi tiết **kiến trúc tổng thể, hạ tầng SynapseOne, từng module backend/frontend, các luồng nghiệp vụ end-to-end, chiến lược kiểm thử tự động** và **các mẫu thiết kế trọng yếu** được áp dụng trong dự án **Unimentor (VIC Hackathon MVP)**.

---

## MỤC LỤC
1. [Bức tranh tổng thể & Kiến trúc 2 tầng](#1-bức-tranh-tổng-thể--kiến-trúc-2-tầng)
2. [Hiểu về 10 dịch vụ SynapseOne dùng trong dự án](#2-hiểu-về-10-dịch-vụ-synapseone-dùng-trong-dự-án)
3. [Giải phẫu Backend (`server/src/`)](#3-giải-phẫu-backend-serversrc)
4. [Giải phẫu 5 luồng nghiệp vụ cốt lõi (End-to-End)](#4-giải-phẫu-5-luồng-nghiệp-vụ-cốt-lõi-end-to-end)
5. [Giải phẫu Frontend (`client/src/`)](#5-giải-phẫu-frontend-clientsrc)
6. [Bộ kiểm thử tự động (Unit · SynapseOne · E2E)](#6-bộ-kiểm-thử-tự-động-unit--synapseone--e2e)
7. [Các kỹ thuật & Design Pattern trọng yếu](#7-các-kỹ-thuật--design-pattern-trọng-yếu)
8. [Bộ câu hỏi Vấn đáp Hackathon thường gặp & Gợi ý trả lời](#8-bộ-câu-hỏi-vấn-đáp-hackathon-thường-gặp--gợi-ý-trả-lời)

---

## 1. Bức tranh tổng thể & Kiến trúc 2 tầng

Unimentor được thiết kế theo mô hình **Ứng dụng Tầng 2 (Tier-2 Application)** xây dựng trên **Nền tảng PaaS Tầng 1 (Tier-1 PaaS — SynapseOne)**.

```text
┌──────────────────────────────────────────────────────────────────────┐
│  FRONTEND (React 19 + Vite + Tailwind CSS) — http://localhost:5175   │
│  • Trang chủ, Đăng nhập/Đăng ký, Khám phá AI, Hồ sơ & AI Twin,       │
│    SOS 15 phút, Lịch hẹn 1–1 (Lịch tuần), Auto-Roadmap,              │
│    Cây gia phả tri thức, Đăng ký Cố vấn, Cổng Quản trị chuyên biệt   │
│  • Tách gói theo tuyến (React.lazy) + Nhận dữ liệu realtime qua SSE  │
└───────────────────────────┬──────────────────────────────────────────┘
                            │ HTTP REST (/api/*) + SSE (/api/system/realtime)
                            ▼
┌──────────────────────────────────────────────────────────────────────┐
│  BACKEND API (Node.js + Express + TypeScript) — http://localhost:4200│
│  • Xác thực người dùng (JWT + Scrypt + Faststore Session TTL)        │
│  • Điều phối AI (Matching, RAG AI Twin, Auto-Roadmap + retry LLM)    │
│  • Điều phối chống trùng lặp (Distributed Lock + ifVersion)          │
│  • Cầu nối Realtime (SynapseStream Tailer ──► Browser SSE)           │
│  • Worker chạy nền (SynapseQueue Consumer nhắc tiến độ lộ trình)     │
└───────────────────────────┬──────────────────────────────────────────┘
                            │ @synapseone/sdk (HTTPS + X-API-Key / Bearer)
                            ▼
┌──────────────────────────────────────────────────────────────────────┐
│  SYNAPSEONE GATEWAY (Tier-1 PaaS) — https://api.synapseone.space     │
│  IAM · Base (Doc/Vector/Graph) · Faststore · Inference · Search ·    │
│  OCS · Stream · Queue · Workflow (Human Tasks) · Notifications       │
└──────────────────────────────────────────────────────────────────────┘
```

### Vì sao tách Backend Express làm tầng trung gian thay vì gọi SynapseOne trực tiếp từ React?
1. **Bảo mật khóa bí mật:** `SYNAPSEONE_API_KEY` nằm hoàn toàn trong tệp `.env` phía máy chủ, không bao giờ lộ ra trình duyệt.
2. **Kiểm soát phân quyền ứng dụng (App-level RBAC):** Backend xác thực rõ vai trò `MEMBER`, `ADMIN` và trạng thái phê duyệt Cố vấn (`approvalStatus === 'APPROVED'`) trước khi cho phép tiếp nhận phiên SOS, quản lý lịch cố vấn hay thao tác trên cổng Quản trị.
3. **Điều phối đa dịch vụ nguyên tử trong 1 thao tác:** Khi Cố vấn chuyển lịch hẹn sang `COMPLETED`, Backend điều phối tuần tự **SynapseBase → SynapseInference → SynapseQueue → SynapseFlow → SynapseBase Graph → SynapseNotifications → SynapseStream** một cách đồng bộ và có cơ chế dự phòng an toàn.

---

## 2. Hiểu về 10 dịch vụ SynapseOne dùng trong dự án

| Dịch vụ SynapseOne | Bản chất kỹ thuật | Unimentor sử dụng để làm gì? |
|---|---|---|
| **Synapse Gateway & IAM** | Cổng API thống nhất & xác thực tenant (`/health`, `/ready`, `/v1/auth/verify`) | Xác thực `X-API-Key` hoặc IAM Login và theo dõi tình trạng 13 upstream theo thời gian thực. |
| **SynapseBase (Documents)** | CSDL tài liệu JSON (NoSQL) hỗ trợ `ifVersion` (optimistic concurrency) | Lưu toàn bộ **13 collection**: `unimentor_users`, `unimentor_mentor_applications`, `unimentor_knowledge_chunks`, `unimentor_slots`, `unimentor_bookings`, `unimentor_sos_tickets`, `unimentor_chat_messages`, `unimentor_roadmaps`, `unimentor_reviews`, `unimentor_ai_twin_chats`, `unimentor_graph`, `unimentor_app_notifications`, `unimentor_content_submissions`. |
| **SynapseBase (Vector Search)** | Tìm kiếm tương đồng vector cosine trực tiếp trên collection | Lưu vector nhúng của hồ sơ Cố vấn và các khối tri thức CV/ghi chú (`unimentor_knowledge_chunks`) cho AI Matching & AI Twin 24/7. |
| **SynapseBase (Property Graph)** | CSDL đồ thị nút (Node) & cạnh có hướng (Edge) + duyệt BFS (`graphQuery`) | Lưu **Cây gia phả tri thức (`unimentor_graph`)**: nút `Student`/`Mentor` và cạnh `MENTORED` phản ánh chuỗi truyền đạt tri thức nhiều thế hệ. |
| **Synapse Faststore** | Kho Key-Value tốc độ cao hỗ trợ TTL & Distributed Lock | 3 nhiệm vụ: (1) Lưu phiên đăng nhập để thu hồi tức thì khi đăng xuất; (2) Lưu trạng thái Cố vấn trực tuyến (`TTL 180s`); (3) **Khóa phân tán (`lockAcquire`)** chống tiếp nhận trùng phiên SOS và chống đặt trùng khung giờ. |
| **SynapseInference** | AI Runtime gồm LLM Chat Proxy, Embeddings cục bộ (384 chiều) & Decision Router | (1) `embeddings`: nhúng ngữ nghĩa văn bản; (2) `chat`: xếp hạng AI Matching, trả lời AI Twin & trích xuất Auto-Roadmap; (3) `decision/route`: phân loại câu hỏi chuyên sâu cần đặt lịch gặp Cố vấn trực tiếp. |
| **SynapseSearch** | Tìm kiếm Full-text & Hybrid (lexical + semantic) có reindex | Tăng độ chính xác khi tìm Cố vấn kết hợp cả thuật ngữ kỹ thuật chính xác (`React`, `SQL`) lẫn ngữ nghĩa. |
| **SynapseOCS** | Object Cloud Storage chuẩn S3 có bucket, metadata & presigned URL | Lưu tệp CV/tài liệu ứng tuyển Cố vấn, tài liệu kiểm duyệt và ảnh/tệp đính kèm trong phòng Chat 1–1 & SOS (`bucket: unimentor-files`). |
| **SynapseStream** | Event Streaming dạng append-only log đọc theo con trỏ (`fromId`) | Phát và đồng bộ sự kiện thời gian thực qua 4 topic (`sos`, `chat`, `booking`, `notification`). |
| **SynapseQueue** | Hàng đợi tin nhắn hỗ trợ phát trễ (`delaySeconds`), `consume`/`ack`/`nack` | Hẹn lịch nhắc tiến độ Auto-Roadmap tự động sau buổi cố vấn (mặc định trễ 45 giây phục vụ trình diễn). |
| **SynapseFlow & Human Tasks** | Engine tự động hóa quy trình & bước phê duyệt con người bền vững | Tạo `Human Task` khi sinh viên đăng ký làm Cố vấn cho Quản trị viên thẩm định; kích hoạt workflow `unimentor-post-session-roadmap` sau buổi học. |
| **SynapseNotifications** | Outbox thông báo đa kênh có template và chống gửi trùng (`idempotencyKey`) | Gửi thông báo duyệt hồ sơ Cố vấn, duyệt bài viết/tài liệu, đặt lịch mới, yêu cầu SOS, Auto-Roadmap và nhắc tiến độ. |

---

## 3. Giải phẫu Backend (`server/src/`)

### 3.1. Cấu hình & Hằng số (`server/src/config/`)
- **`env.ts`**: Nạp tệp `.env` ở thư mục gốc (`d:\VIC hackathon\.env`), xuất cấu hình chuẩn và kiểm tra chứng thực qua `hasSynapseCredentials()`.
- **`constants.ts`**:
  - `MAJORS`: Định nghĩa 7 chuyên ngành chuẩn (`IT`, `GT`, `DA`, `EF`, `EL`, `DM`, `CE`).
  - `STUDENT_ID_REGEX` & `parseStudentId()`: Kiểm tra định dạng `^(1[5-9]|2[0-6])(IT|GT|DA|EF|EL|DM|CE)(\d{3})$` (VD: `23IT432` → khóa `K23`, ngành `Công nghệ phần mềm`).
  - `COLLECTIONS`, `STREAM_TOPICS`, `QUEUES`, `FASTSTORE_PREFIX`, `SYNAPSE_SERVICE_MAPPING`.

### 3.2. Lớp tích hợp SynapseOne (`server/src/synapse/`)
- **`client.ts`**: Singleton `getSynapseClient()` + `getBase()` + `ensureSynapseAuth()`.
- **`bootstrap.ts`**: Khởi tạo idempotent toàn bộ **13 collections SynapseBase**, bucket OCS `unimentor-files`, 4 stream topics, 1 queue, 3 mẫu thông báo và workflow `unimentor-post-session-roadmap` (`0 warnings`).
- **`helpers.ts`**: Gom tập trung các tiện ích dùng chung cho toàn bộ route:
  - Quản lý trạng thái trực tuyến qua Faststore (`setMentorPresence`, `clearMentorPresence`, `isMentorOnline`, `getOnlineMentorIds`, `getOnlineMentors`) — thay thế các vòng lặp `exists` N+1 bằng 1 lệnh `listKeys` duy nhất.
  - Chuẩn hóa tải tệp lên SynapseOCS (`uploadChatAttachmentToOcs`, `uploadMentorFileToOcs`).
- **`realtime.ts`**: Quản lý kết nối **SSE** và `startSynapseStreamTailer()` (chu kỳ `4000ms` kèm tự động backoff khi gặp HTTP `429`, trong khi sự kiện cùng máy chủ được đẩy tức thì `0ms`).
- **`workers.ts`**: `startRoadmapReminderWorker()` (chu kỳ `12000ms` kèm 429 backoff) tiêu thụ job từ **SynapseQueue**, kiểm tra hạng mục còn lại trong SynapseBase rồi gửi nhắc nhở và `ack`/`nack`.
- **`notifications.ts`**: Gửi thông báo đồng thời 3 lớp: **SynapseNotifications** → **SynapseBase** → **SynapseStream/SSE**.

### 3.3. Tầng Bảo mật, Tiện ích & Nghiệp vụ (`middleware/`, `utils/`, `services/`)
- **`middleware/auth.ts`**: `requireSynapseReady`, `requireAuth` (kiểm tra JWT + xác minh phiên còn hoạt động trong Faststore), `requireAdmin`, `requireApprovedMentor`.
- **`utils/crypto.ts`**: Băm mật khẩu `crypto.scryptSync` + salt 16 byte + so sánh `crypto.timingSafeEqual`.
- **`utils/documents.ts`**: Bọc CRUD SynapseBase (`getDocOrNull`, `listAllDocs`, `saveDoc`, `removeDoc`) với cơ chế `withRateLimitRetry` tự phục hồi khi gặp HTTP `429`, cùng `extractTextFromUpload()` và `chunkText()`.
- **`services/ai.service.ts`**:
  - `callInferenceChat()`: Hàm gọi LLM trung tâm có cơ chế tự thử lại 1 lần và ngân sách `max_tokens` (`1200–1800`) tương thích mô hình suy luận (`reasoning` model) trên SynapseInference.
  - `indexMentorKnowledge()`, `matchTopMentors()`, `chatWithMentorTwin()`, `generateAutoRoadmapFromSession()`.
- **`services/schedule.service.ts`**: Quản lý lịch tuần kiểu Google Calendar gồm 7 ngày × 9 khung giờ (`63 ô/tuần`), lưu lịch bận theo từng tuần (`mergeMentorWeekBusySlots`) và tự suy diễn khung giờ còn trống cho Học viên (`buildMentorWeeklySchedule`).
- **`services/graph.service.ts`**: Đồng bộ nút/cạnh `MENTORED` trên `unimentor_graph` và tính thế hệ lan tỏa `F0 → F1 → F2 → F3` bằng thuật toán BFS.

### 3.4. Tầng Tuyến API (`server/src/routes/`)
- `auth.routes.ts`, `mentors.routes.ts`, `admin.routes.ts`, `sos.routes.ts`, `bookings.routes.ts`, `roadmaps.routes.ts`, `graph.routes.ts`, `files.routes.ts`, `system.routes.ts`.

---

## 4. Giải phẫu 5 luồng nghiệp vụ cốt lõi (End-to-End)

### Luồng A: Đăng ký chuẩn hóa SV → Nộp đơn Cố vấn → Phê duyệt trên Cổng Quản trị
1. Sinh viên nhập MSSV (`23IT432`) → xác thực định dạng `K15–K26` + 7 ngành, mặc định `role: 'MEMBER'`, `approvalStatus: 'NONE'`.
2. Sinh viên nộp đơn làm Cố vấn kèm CV/tài liệu tại `/become-mentor` → lưu tệp lên **SynapseOCS**, tạo **SynapseFlow Human Task** và chuyển `PENDING`.
3. Quản trị viên thao tác trên `/admin` (giao diện chuyên biệt chỉ hiển thị **Trang chủ** & **Quản lý hệ thống**): phê duyệt hồ sơ → kích hoạt `isMentor`, tự động chạy `indexMentorKnowledge()` cho AI Twin 24/7 và đồng bộ nút lên Property Graph.

### Luồng B: AI Matching Top 3 & Mentor AI Twin 24/7
1. Học viên mô tả nhu cầu học tập bằng ngôn ngữ tự nhiên trên `ExplorePage.tsx`.
2. `matchTopMentors()` kết hợp **Faststore Cache + Vector Search + Hybrid Search + Lexical Boost + LLM Rerank** trả về Top 3 Cố vấn kèm lý do cụ thể và **3 câu hỏi mẫu**.
3. Chọn câu hỏi mẫu để trao đổi với **AI Twin 24/7** (`MentorDetailPage.tsx`), có trích dẫn nguồn CV và bộ định tuyến `Decision-2.0` gợi ý đặt lịch gặp Cố vấn trực tiếp khi câu hỏi cần phân tích chuyên sâu.

### Luồng C: Điều động hỗ trợ khẩn cấp SOS 20 phút & Hàng chờ
```text
Học viên gửi yêu cầu SOS 20p ──► Lưu ticket (OPEN, dispatchExpiresAt=+20p) vào SynapseBase
                              └──► Ưu tiên điều động & thông báo khẩn cấp tới Cố vấn trực tuyến qua SynapseStream + SynapseNotifications

Trường hợp 1 — Có Cố vấn tiếp nhận (trong 20p hoặc từ hàng chờ WAITING):
  ├──► Cố vấn A: faststore.lockAcquire('unimentor-sos-claim-<id>', { waitMs: 0 }) ──► acquired: TRUE
  │     └──► Ghi status='CLAIMED', expiresAt=+20p với ifVersion ──► HTTP 200 thành công
  │     └──► SynapseStream phát SOS_CLAIMED ──► Mở phòng trao đổi đếm ngược 20:00
  └──► Cố vấn B: lockAcquire(..., { waitMs: 0 }) ──► acquired: FALSE ──► HTTP 409 ALREADY_CLAIMED

Trường hợp 2 — Hết 20 phút chưa có Cố vấn nhận:
  └──► Worker giám sát tự động chuyển status='WAITING' (lui về hàng chờ tiếp tục đợi)
       └──► Phát SOS_WAITING qua SynapseStream + thông báo Học viên (Học viên có thể đợi hoặc bấm Điều động lại 20p)
```

### Luồng D: Đồng bộ lịch tuần 1–1 Mentor ↔ Mentee, Tài liệu PDF & Auto-Roadmap
1. Cố vấn chọn khung giờ bận trên lưới tuần 7 ngày (`SessionsPage.tsx`); Học viên chọn khung giờ trống trên `MentorDetailPage.tsx` và theo dõi lịch đã đặt trên lưới tuần đồng bộ (`GET /api/bookings/mentee-schedule`). Mọi thao tác đặt, xác nhận, từ chối hay đổi lịch bận đều phát `MENTOR_SCHEDULE_UPDATED` qua **SynapseStream/SSE** để hai phía cập nhật tức thì, đồng thời chống đặt trùng cả phía Cố vấn lẫn Học viên.
2. Toàn bộ CV, hồ sơ cố vấn và tài liệu học tập được chuẩn hóa **định dạng PDF (.pdf)** (`server/src/utils/pdf.ts`) lưu trên **SynapseOCS** (`application/pdf`) và hiển thị trực tiếp trên trình duyệt qua `/api/files/*`.
3. Cố vấn xác nhận (`CONFIRMED`) → mở khóa phòng Chat 1–1 realtime hỗ trợ gửi tài liệu PDF/ảnh. Khi hoàn tất (`COMPLETED`) → **SynapseInference** trích xuất Checklist lộ trình có hạn chót (`unimentor_roadmaps`), **SynapseQueue** hẹn nhắc tiến độ tự động, **SynapseFlow** ghi nhận workflow, **Property Graph** thêm cạnh `MENTORED` và mở biểu mẫu đánh giá 1–5 sao.

### Luồng E: Cây gia phả tri thức (Mentorship Knowledge Graph)
- Mỗi phiên cố vấn 1–1 hoặc SOS hoàn tất tự động cập nhật cạnh `MENTORED` trên `unimentor_graph`, trực quan hóa sự lan tỏa tri thức nhiều thế hệ `F0 → F1 → F2 → F3`.

---

## 5. Giải phẫu Frontend (`client/src/`)

- **Hệ thống nhận diện**: Deep Pine Green (`#0A5C36`), Dusty Blossom Rose (`#FF69B4`), nền `#f5f8f7`, font `Be Vietnam Pro` + `JetBrains Mono`, hiệu ứng 3D `TiltCard`, khóa tràn ngang (`overflow-x: clip`).
- **Tối ưu tải trang**: [App.tsx](file:///d:/VIC%20hackathon/client/src/App.tsx) dùng `React.lazy` + `Suspense` tách gói theo từng trang (gói chính `368 kB`, `~109 kB gzip`), bật `noUnusedLocals` & `noUnusedParameters`.
- **Cổng Quản trị mô-đun hóa**: [AdminPage.tsx](file:///d:/VIC%20hackathon/client/src/pages/AdminPage.tsx) tách thành 5 thành phần chuyên trách trong `client/src/components/admin/` (`AdminOverviewTab`, `AdminApplicationsTab`, `AdminContentTab`, `AdminUsersTab`, `AdminSessionsTab`), đồng bộ 2 mục điều hướng dành riêng cho Quản trị viên (**Trang chủ** & **Quản lý hệ thống**).

---

## 6. Bộ kiểm thử tự động (Unit · SynapseOne · E2E)

Dự án tích hợp 3 tệp kiểm thử chạy bằng `node:test` gốc của Node.js (không cần framework ngoài), tự dọn sạch toàn bộ dữ liệu tạm sau khi kết thúc:

| Tệp kiểm thử | Lệnh chạy | Phạm vi xác minh |
|---|---|---|
| `server/tests/unit.test.ts` | `npm run test:unit` | Chuẩn hóa MSSV `K15–K26` & 7 ngành, `scrypt`/JWT, ẩn trường nhạy cảm, chunking RAG, lịch tuần 63 ô. |
| `server/tests/synapse.integration.test.ts` | `npm run test:synapse` | Kiểm định trực tiếp 9 dịch vụ SynapseOne: Gateway/IAM, Base CRUD + `ifVersion` `409`, Faststore KV + Lock, OCS, Stream, Queue, Property Graph, Inference, Notifications & Flow. |
| `server/tests/api.e2e.test.ts` | `npm run test:e2e` | Kiểm định End-to-End toàn luồng HTTP A → E: Auth + thu hồi phiên Faststore, RBAC, AI Matching + AI Twin, đua tiếp nhận SOS (`200` vs `409`), Đặt lịch → Xác nhận → Chat tệp OCS → Hoàn thành & Auto-Roadmap → Đánh giá 5 sao, Nộp đơn Cố vấn → Admin phê duyệt, và Cây gia phả tri thức. |

Chạy trọn bộ một lệnh: `npm test`.

---

## 7. Các kỹ thuật & Design Pattern trọng yếu

1. **Two-Layer Concurrency Control (Khóa 2 lớp chống trùng lặp):** Faststore Distributed Lock (`waitMs: 0`) kết hợp Optimistic Concurrency (`ifVersion`) trên SynapseBase.
2. **RAG theo từng Cố vấn:** Kho vector chunk tách biệt theo `mentorId` kèm trích dẫn nguồn và bộ định tuyến `Decision-2.0`.
3. **Hybrid Realtime Bridge (SynapseStream + SSE):** Đẩy tức thì trong cùng máy chủ đồng thời đồng bộ chéo qua SynapseStream có cơ chế khử trùng lặp `seenEventIds` và tự backoff khi chạm giới hạn tần suất.
4. **Delayed Job Worker (SynapseQueue):** Tách thông báo nhắc tiến độ ra khỏi luồng HTTP chính với `delaySeconds` và `consume`/`ack`/`nack`.
5. **Resilient AI Pipeline:** `callInferenceChat()` + `safeParseJson()` + nhánh fallback có căn cứ bảo đảm hệ thống luôn ổn định ngay cả khi nhà cung cấp LLM thượng nguồn gặp gián đoạn tạm thời.

---

## 8. Bộ câu hỏi Vấn đáp Hackathon thường gặp & Gợi ý trả lời

- **Hỏi:** *Nếu 2 Cố vấn cùng chọn "Tiếp nhận phiên SOS" tại đúng một thời điểm thì hệ thống xử lý thế nào?*
  - **Đáp:** Lớp 1 dùng khóa phân tán `lockAcquire` của **Synapse Faststore** (`waitMs: 0`) trả `acquired: false` và HTTP `409` ngay cho yêu cầu đến sau; lớp 2 dùng `ifVersion` của **SynapseBase**. Kịch bản này đã được kiểm chứng tự động bằng bài test đua song song trong `api.e2e.test.ts`.
- **Hỏi:** *Làm sao bảo đảm Mentor AI Twin trả lời đúng tri thức của từng Cố vấn?*
  - **Đáp:** Khi Quản trị viên phê duyệt hồ sơ, CV và ghi chú được lưu trên **SynapseOCS**, cắt đoạn (`chunkText`), nhúng vector 384 chiều qua **SynapseInference Embeddings** và gắn `mentorId`. Khi hỏi AI Twin, hệ thống truy vấn Vector Search lọc đúng `mentorId` để dựng ngữ cảnh RAG và dùng `Decision-2.0` phát hiện câu hỏi cần gặp Cố vấn 1–1.
- **Hỏi:** *Tại sao dùng Property Graph cho Cây gia phả tri thức?*
  - **Đáp:** **SynapseBase Property Graph** lưu trực tiếp nút và cạnh có hướng `MENTORED`, cho phép duyệt sâu nhiều thế hệ (`depth <= 5`) tự nhiên bằng `graphQuery` thay vì phải tự nối nhiều bảng quan hệ.
- **Hỏi:** *Tính năng Auto-Roadmap có thật sự tự động hẹn nhắc tiến độ không?*
  - **Đáp:** Có. Khi Cố vấn xác nhận `COMPLETED`, Backend gọi **SynapseInference** trích xuất Checklist có hạn chót, kích hoạt **SynapseFlow** và đẩy job trễ vào **SynapseQueue**. Worker chạy nền sẽ `consume` khi đến hạn và gửi thông báo nhắc tiến độ qua **SynapseNotifications** + SSE.
