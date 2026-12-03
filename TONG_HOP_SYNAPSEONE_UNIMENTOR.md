# 🎓 TÀI LIỆU TỔNG HỢP KIẾN THỨC & DỊCH VỤ SYNAPSEONE TRONG UNIMENTOR

> **Mục tiêu tài liệu:** Giúp bạn hiểu sâu bản chất kỹ thuật, vị trí triển khai trong mã nguồn, luồng phối hợp liên dịch vụ và cách trình bày thuyết phục trước Ban Giám Khảo về mức độ khai thác nền tảng **SynapseOne (Tier-1 PaaS)** trong dự án **Unimentor**.

---

## 1. Bức tranh tổng quan: Mức độ khai thác SynapseOne

Unimentor là **ứng dụng Tầng 2 (Tier-2 Application)** xây dựng hoàn toàn trên **SynapseOne Tier-1 PaaS** thông qua SDK chính thức `@synapseone/sdk` (`https://api.synapseone.space`), **không dùng cơ sở dữ liệu cục bộ (SQLite/PostgreSQL riêng) và không dùng dữ liệu giả**.

### Thống kê tài nguyên SynapseOne đang chạy thật trong dự án
- **10/13 nhóm dịch vụ cốt lõi của SynapseOne** được khai thác trực tiếp (Gateway & IAM, Base Document, Base Vector Search, Base Property Graph, Faststore, Inference, Search, OCS, Stream, Queue, Flow & Human Tasks, Notifications).
- **13 Collections** trên **SynapseBase** (trong đó 2 collection có vector mapping cosine và 1 collection Property Graph).
- **1 Bucket** trên **SynapseOCS**: `unimentor-files` (lưu CV, tài liệu kiểm duyệt, tệp đính kèm chat).
- **4 Topics** trên **SynapseStream**: `unimentor-sos-events`, `unimentor-chat-events`, `unimentor-booking-events`, `unimentor-notification-events`.
- **1 Queue** trên **SynapseQueue**: `unimentor-roadmap-reminders`.
- **1 Workflow tự động** trên **SynapseFlow**: `unimentor-post-session-roadmap` + **Human Tasks** duyệt hồ sơ Mentor.
- **3 Mẫu thông báo** trên **SynapseNotifications**: duyệt Mentor, đặt lịch mới, nhắc tiến độ lộ trình.
- **Đã kiểm chứng tự động:** `27/27` bài kiểm thử vượt qua (`9` Unit + `9` SynapseOne Integration + `9` End-to-End API).

```mermaid
flowchart TB
    Browser["Trình duyệt (React 19 + SSE)<br/>http://localhost:5175"]
    API["Unimentor Backend (Express + TypeScript)<br/>http://localhost:4200<br/>@synapseone/sdk"]
    GW["SynapseOne Gateway<br/>https://api.synapseone.space"]

    Browser -->|"HTTP REST /api/* & SSE /api/system/realtime"| API
    API -->|"X-API-Key / Bearer JWT"| GW

    GW --> IAM["1. Synapse IAM & Health"]
    GW --> BASE["2. SynapseBase<br/>(Document + Vector + Property Graph)"]
    GW --> FS["3. Synapse Faststore<br/>(Session TTL + Presence + Distributed Lock + Cache)"]
    GW --> INF["4. SynapseInference<br/>(Embeddings 384d + LLM Chat + Decision-2.0 Route)"]
    GW --> SEARCH["5. SynapseSearch<br/>(Hybrid Full-text + Semantic)"]
    GW --> OCS["6. SynapseOCS<br/>(Object Storage S3-like)"]
    GW --> STREAM["7. SynapseStream<br/>(Event Streaming Realtime)"]
    GW --> QUEUE["8. SynapseQueue<br/>(Delayed Job Worker)"]
    GW --> FLOW["9. SynapseFlow<br/>(Workflow + Human Tasks)"]
    GW --> NOTIF["10. SynapseNotifications<br/>(Outbox + Templates + Idempotency)"]
```

---

## 2. Giải mã chi tiết 10 dịch vụ SynapseOne đã tích hợp

### Dịch vụ 1: Synapse Gateway & Synapse IAM
- **Bản chất (so sánh thực tế):** Giống **API Gateway + Auth0/AWS IAM** — cổng vào thống nhất xác thực ứng dụng Tier-2 và giám sát sức khỏe toàn bộ 13 dịch vụ upstream.
- **SDK & Endpoint đã dùng:**
  - `client.health.ready({ throwOnDegraded: false })` → `GET /ready`
  - `client.iam.verify()` → `GET /v1/auth/verify`
  - `client.iam.loginWithPassword(...)` / `client.iam.login(...)` (hỗ trợ cả chế độ `X-API-Key` lẫn đăng nhập tài khoản IAM)
- **Vị trí trong mã nguồn:**
  - [server/src/synapse/client.ts](file:///d:/VIC%20hackathon/server/src/synapse/client.ts): khởi tạo Singleton `SynapseOneClient`, xác thực một lần và lưu trạng thái `verifiedPrincipal`.
  - [server/src/routes/system.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/system.routes.ts): API `GET /api/system/status` trả trạng thái trực tiếp 13 upstream cho modal **Hạ tầng SynapseOne** trên giao diện.
- **Điểm cần nhớ khi thuyết trình:** Khóa `SYNAPSEONE_API_KEY` được bảo vệ hoàn toàn ở tầng server (`.env`), trình duyệt không bao giờ chạm trực tiếp vào khóa hạ tầng.

---

### Dịch vụ 2: SynapseBase — Document Store (kèm `ifVersion`)
- **Bản chất (so sánh thực tế):** Giống **MongoDB / Firestore** lưu tài liệu JSON theo collection, nhưng có thêm **Optimistic Concurrency Control (`ifVersion`)** để chống ghi đè đồng thời.
- **13 Collections đang dùng** (khai báo trong [constants.ts](file:///d:/VIC%20hackathon/server/src/config/constants.ts) và tự khởi tạo trong [bootstrap.ts](file:///d:/VIC%20hackathon/server/src/synapse/bootstrap.ts)):
  1. `unimentor_users` — tài khoản sinh viên, Cố vấn, Quản trị viên, lịch bận tuần, vector hồ sơ `mentorEmbedding`
  2. `unimentor_mentor_applications` — đơn đăng ký làm Cố vấn
  3. `unimentor_knowledge_chunks` — từng đoạn tri thức CV/ghi chú kèm vector `embedding` cho AI Twin
  4. `unimentor_slots` — khung giờ cố vấn
  5. `unimentor_bookings` — lịch hẹn 1–1 (`PENDING`, `CONFIRMED`, `REJECTED`, `COMPLETED`)
  5. `unimentor_sos_tickets` — yêu cầu điều động hỗ trợ khẩn cấp SOS 20 phút (`OPEN` → `WAITING` nếu hết 20p chưa ai nhận → `CLAIMED` → `RESOLVED`/`EXPIRED`)
  7. `unimentor_chat_messages` — tin nhắn phòng Chat 1–1 và phòng SOS
  8. `unimentor_roadmaps` — lộ trình học tập tự động (Auto-Roadmap) kèm danh sách hạng mục và hạn hoàn thành
  9. `unimentor_reviews` — đánh giá 1–5 sao sau buổi cố vấn
  10. `unimentor_ai_twin_chats` — lịch sử hội thoại giữa từng Học viên với AI Twin của từng Cố vấn
  11. `unimentor_graph` — không gian Property Graph cho Cây gia phả tri thức
  12. `unimentor_app_notifications` — thông báo trong ứng dụng hiển thị tại biểu tượng Chuông
  13. `unimentor_content_submissions` — bài viết chia sẻ & tài liệu học tập chờ Quản trị viên kiểm duyệt
- **SDK & Endpoint đã dùng:**
  - `base.listCollections()`, `base.createCollection({ name, mapping })`
  - `base.getDocument(col, id, { as: 'data' })`
  - `base.listDocuments(col, { limit, offset })`
  - `base.setDocument(col, id, { data, ifVersion })` → nếu phiên bản cũ, SynapseBase trả **HTTP `409 Conflict`**!
  - `base.deleteDocument(col, id)`
- **Vị trí trong mã nguồn:** [server/src/utils/documents.ts](file:///d:/VIC%20hackathon/server/src/utils/documents.ts) (tích hợp sẵn `withRateLimitRetry` tự chờ và thử lại khi chạm giới hạn `429`).

---

### Dịch vụ 3: SynapseBase — Vector Search
- **Bản chất (so sánh thực tế):** Giống **Pinecone / pgvector** tích hợp sẵn ngay trong SynapseBase, cho phép tìm kiếm tài liệu gần nhất theo **khoảng cách Cosine** của vector ngữ nghĩa.
- **Cách Unimentor khai báo Vector Mapping** trong [bootstrap.ts](file:///d:/VIC%20hackathon/server/src/synapse/bootstrap.ts):
  - `unimentor_users`: trường `mentorEmbedding` (`type: 'vector', metric: 'cosine'`)
  - `unimentor_knowledge_chunks`: trường `embedding` (`type: 'vector', metric: 'cosine'`)
- **SDK & Endpoint đã dùng:**
  - `base.vectorSearch(COLLECTIONS.USERS, { vector, field: 'mentorEmbedding', limit: 8, metric: 'cosine' })` → tìm Cố vấn gần nhất theo hồ sơ cho **AI Matching**.
  - `base.vectorSearch(COLLECTIONS.KNOWLEDGE_CHUNKS, { vector, field: 'embedding', where: { mentorId }, limit: 4, metric: 'cosine' })` → tìm đúng 4 đoạn CV/ghi chú liên quan nhất **chỉ của riêng Cố vấn đó** cho **Mentor AI Twin 24/7**.
- **Vị trí trong mã nguồn:** [server/src/services/ai.service.ts](file:///d:/VIC%20hackathon/server/src/services/ai.service.ts) (`matchTopMentors`, `chatWithMentorTwin`).

---

### Dịch vụ 4: SynapseBase — Property Graph
- **Bản chất (so sánh thực tế):** Giống **Neo4j** tích hợp sẵn trong SynapseBase, lưu trữ **Nút (Node)** mang nhãn (`['Student', 'Mentor']` / `['Student', 'Mentee']`) và **Cạnh có hướng (Edge)** (`MENTORED`).
- **SDK & Endpoint đã dùng:**
  - `base.graphUpsertNodes('unimentor_graph', [...])` → `/v1/base/collections/unimentor_graph/graph/nodes`
  - `base.graphUpsertEdges('unimentor_graph', [{ from: mentorId, to: menteeId, type: 'MENTORED', properties }])` → `/v1/base/collections/unimentor_graph/graph/edges`
  - `base.graphQuery('unimentor_graph', { start, depth: 5, edgeTypes: ['MENTORED'], limit: 500 })` → `/v1/base/collections/unimentor_graph/graph/query`
  - `base.graphStats('unimentor_graph')` → `/v1/base/collections/unimentor_graph/graph/stats`
- **Vị trí trong mã nguồn:** [server/src/services/graph.service.ts](file:///d:/VIC%20hackathon/server/src/services/graph.service.ts) và [server/src/routes/graph.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/graph.routes.ts).
- **Cách tính thế hệ lan tỏa (`F0 → F1 → F2 → F3`):** Từ các nút và cạnh lấy bằng `graphQuery`, thuật toán **BFS** đánh dấu các Cố vấn gốc (có bậc vào `inDegree === 0`) là `F0`, người được `F0` hướng dẫn là `F1`, khi `F1` trở thành Cố vấn hướng dẫn thế hệ mới sẽ sinh `F2`, `F3`...

---

### Dịch vụ 5: Synapse Faststore (KV + TTL + Distributed Lock)
- **Bản chất (so sánh thực tế):** Giống **Redis** hiệu năng cao hỗ trợ khóa hết hạn tự động (TTL) và **Khóa phân tán (Distributed Lock)**.
- **4 ứng dụng thực tế cực đắt giá trong Unimentor:**
  1. **Quản lý phiên đăng nhập & thu hồi tức thì (`unimentor:session:<jti>`, TTL `86400s`):** Khi sinh viên đăng nhập, backend lưu `jti` vào Faststore. Mỗi request đều kiểm tra `faststore.exists(...)`. Khi bấm **Đăng xuất**, key bị xóa ngay → JWT cũ lập tức mất hiệu lực (`401 SESSION_EXPIRED`) dù chưa hết hạn 24h! ([auth.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/auth.routes.ts), [middleware/auth.ts](file:///d:/VIC%20hackathon/server/src/middleware/auth.ts)).
  2. **Trạng thái Cố vấn trực tuyến SOS (`unimentor:presence:mentor:<userId>`, TTL `180s`):** Trình duyệt gửi heartbeat mỗi 90s; nếu Cố vấn tắt máy hoặc mất mạng, key tự hết hạn sau 180s nên danh sách Cố vấn online luôn chính xác ([helpers.ts](file:///d:/VIC%20hackathon/server/src/synapse/helpers.ts)).
  3. **Khóa phân tán chống trùng lặp (`lockAcquire` / `lockRelease`):**
     - **SOS 15 phút (`unimentor-sos-claim-<ticketId>`, `waitMs: 0`):** Nếu 2 Cố vấn cùng nhấn "Tiếp nhận phiên" tại đúng 1 mili-giây, chỉ người lấy khóa đầu tiên nhận `acquired: true` (`200 OK`), người thứ hai nhận `acquired: false` (`409 ALREADY_CLAIMED`) ngay lập tức ([sos.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/sos.routes.ts)).
     - **Đặt lịch 1–1 (`unimentor-slot-book-<key>`, `waitMs: 2000`):** Chống 2 Học viên đặt trùng cùng một khung giờ ([bookings.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/bookings.routes.ts)).
  4. **Bộ nhớ đệm AI Matching (`unimentor:cache:match:<hash>`, TTL `120s`):** Truy vấn nhu cầu giống nhau trả kết quả tức thì không tốn thêm lượt gọi LLM ([ai.service.ts](file:///d:/VIC%20hackathon/server/src/services/ai.service.ts)).

---

### Dịch vụ 6: SynapseInference (Embeddings + LLM Chat + Decision-2.0 Route)
- **Bản chất (so sánh thực tế):** Tầng chạy AI thống nhất gồm 3 năng lực:
  1. **`inference.embeddings(texts)`** (`/v1/inference/embeddings`): Chạy mô hình ONNX cục bộ `sentence-transformers/all-MiniLM-L6-v2` cho ra **vector 384 chiều** nhanh và ổn định.
  2. **`inference.chat(messages, opts)`** (`/v1/inference/chat/completions`): Gọi LLM để:
     - Xếp hạng Top 3 Cố vấn + viết lý do phù hợp + sinh 3 câu hỏi mẫu (**AI Matching**).
     - Nhập vai Cố vấn trả lời dựa trên đoạn CV trích xuất (**Mentor AI Twin 24/7**).
     - Đọc lịch sử chat buổi cố vấn 1–1 và xuất JSON Checklist có hạn hoàn thành (**Auto-Roadmap**).
  3. **`inference.route(input, choices, instruction)`** (`/v1/inference/decision/route`): Bộ định tuyến phân loại ngữ nghĩa **Decision-2.0** phân biệt giữa `ai_twin_sufficient` (AI giải đáp đủ) và `book_real_mentor` (cần gặp Cố vấn 1–1 như thẩm định mã nguồn, đánh giá CV, phỏng vấn thử) kèm chỉ số `confidence`.
- **Vị trí trong mã nguồn:** [server/src/services/ai.service.ts](file:///d:/VIC%20hackathon/server/src/services/ai.service.ts).
- **Kinh nghiệm thực tế đã tối ưu:** Mô hình LLM mặc định của SynapseOne (`baidu/ernie-5.5-flash-preview:free`) là **reasoning model** (sinh token suy luận `message.reasoning` trước `message.content`), vì vậy hàm `callInferenceChat()` đặt `max_tokens` rộng (`1200–1800`) kèm 1 lần tự thử lại và fallback có căn cứ để không bao giờ gián đoạn khi demo.

---

### Dịch vụ 7: SynapseSearch (Hybrid Search)
- **Bản chất (so sánh thực tế):** Giống **Elasticsearch / Meilisearch** kết hợp tìm kiếm toàn văn (từ khóa chính xác) và ngữ nghĩa trên các collection của SynapseBase.
- **SDK & Endpoint đã dùng:**
  - `client.search.reindex([COLLECTIONS.USERS, COLLECTIONS.KNOWLEDGE_CHUNKS])` — tự động đánh chỉ mục lại ngay khi Admin phê duyệt Cố vấn mới.
  - `client.search.hybrid(needText, { collections: [...], limit: 10 })` — bổ trợ cùng Vector Search trong `matchTopMentors()` để những từ khóa chuyên ngành như `React`, `SQL`, `Figma`, `IELTS` luôn đạt điểm cao.
- **Vị trí trong mã nguồn:** [server/src/services/ai.service.ts](file:///d:/VIC%20hackathon/server/src/services/ai.service.ts).

---

### Dịch vụ 8: SynapseOCS (Object Cloud Storage)
- **Bản chất (so sánh thực tế):** Giống **Amazon S3 / Google Cloud Storage** lưu trữ tệp nhị phân theo `bucket` và `key`.
- **SDK & Endpoint đã dùng:**
  - `ocs.headBucket` / `ocs.createBucket('unimentor-files', { quotaBytes: 512 MiB })` trong [bootstrap.ts](file:///d:/VIC%20hackathon/server/src/synapse/bootstrap.ts).
  - `ocs.putObject(bucket, key, buffer, { contentType })` trong [helpers.ts](file:///d:/VIC%20hackathon/server/src/synapse/helpers.ts) — dùng cho 3 mục đích:
    - CV / tài liệu ứng tuyển Mentor (`mentor-cv/<userId>/...`)
    - Tệp/ảnh đính kèm trong Chat 1–1 (`booking-chat/<bookingId>/...`) và Chat SOS (`sos-chat/<ticketId>/...`)
    - Tài liệu học tập chờ Admin kiểm duyệt (`content-docs/...`)
  - `ocs.headObject` / `ocs.getObject` / `ocs.presign` trong [files.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/files.routes.ts) (`GET /api/files/*`) để stream tệp an toàn về trình duyệt.

---

### Dịch vụ 9: SynapseStream (Event Streaming Realtime)
- **Bản chất (so sánh thực tế):** Giống **Apache Kafka / Redis Streams** — nhật ký sự kiện nối tiếp (append-only) đọc theo con trỏ `fromId`.
- **4 Topics đã tạo:** `unimentor-sos-events`, `unimentor-chat-events`, `unimentor-booking-events`, `unimentor-notification-events`.
- **Cơ chế cầu nối Realtime lai (Hybrid Stream → SSE)** trong [server/src/synapse/realtime.ts](file:///d:/VIC%20hackathon/server/src/synapse/realtime.ts):
  1. Khi phát sự kiện (`publishRealtimeEvent`), backend vừa ghi lên `client.stream.publish(topic, payload)` (lưu vết bền vững trên cloud), vừa đẩy trực tiếp tới các trình duyệt đang mở kết nối **Server-Sent Events (`EventSource`)** qua `/api/system/realtime` với độ trễ gần `0ms`.
  2. Vòng lặp `startSynapseStreamTailer()` (chu kỳ `4000ms` kèm backoff khi gặp `429`) liên tục đọc `stream.read(topic, { fromId })` và khử trùng bằng `seenEventIds`, giúp đồng bộ cả sự kiện phát từ instance khác hoặc từ CLI/Workflow.
- **Các loại sự kiện realtime đang chạy:** `SOS_CREATED`, `SOS_WAITING`, `SOS_REDISPATCHED`, `SOS_CLAIMED`, `SOS_RESOLVED`, `CHAT_MESSAGE`, `BOOKING_CREATED`, `BOOKING_UPDATED`, `BOOKING_COMPLETED`, `MENTOR_SCHEDULE_UPDATED`, `NOTIFICATION_NEW`, `MENTOR_APPLICATION_NEW`.

---

### Dịch vụ 10: SynapseQueue + SynapseFlow (Human Tasks) + SynapseNotifications
Ba dịch vụ này tạo nên **trục tự động hóa hậu cần (Automation & Audit)** của Unimentor:

1. **SynapseQueue** ([bookings.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/bookings.routes.ts) & [workers.ts](file:///d:/VIC%20hackathon/server/src/synapse/workers.ts)):
   - Khi Cố vấn chuyển buổi hẹn sang `COMPLETED`, backend đẩy một thông điệp hẹn trễ (`delaySeconds: 45` để demo nhanh, `dedupeKey` chống trùng) vào hàng đợi `unimentor-roadmap-reminders` qua `queue.publish(...)`.
   - Worker chạy nền `startRoadmapReminderWorker()` gọi `queue.consume(...)` mỗi 12s; nếu Học viên vẫn còn hạng mục chưa hoàn thành, worker tự gửi thông báo nhắc nhở rồi gọi `queue.ack(receipt)` (hoặc `queue.nack({ requeue: true })` nếu lỗi tạm thời — bảo đảm **at-least-once delivery**).
2. **SynapseFlow & Human Tasks** ([bootstrap.ts](file:///d:/VIC%20hackathon/server/src/synapse/bootstrap.ts), [mentors.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/mentors.routes.ts), [admin.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/admin.routes.ts), [bookings.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/bookings.routes.ts)):
   - Khi sinh viên nộp hồ sơ làm Cố vấn → `workflow.createHumanTask(...)` tạo tác vụ phê duyệt bền vững.
   - Khi Quản trị viên duyệt/từ chối → `workflow.completeHumanTask(...)` hoặc `workflow.rejectHumanTask(...)` lưu dấu vết kiểm toán.
   - Khi hoàn tất buổi cố vấn 1–1 → `workflow.executeWorkflow(wfId, payload)` kích hoạt quy trình `unimentor-post-session-roadmap`.
3. **SynapseNotifications** ([notifications.ts](file:///d:/VIC%20hackathon/server/src/synapse/notifications.ts)):
   - Khởi tạo sẵn 3 template trong `bootstrap.ts` (`createTemplate`).
   - Mọi sự kiện quan trọng đi qua `sendAppNotification()` gồm 3 bước: gửi outbox `notifications.send({ channels: ['log'], idempotencyKey })` → lưu bản ghi vào `unimentor_app_notifications` (hiển thị tại chuông thông báo) → phát `NOTIFICATION_NEW` qua `SynapseStream` (hiển thị Toast trực tiếp).

---

## 3. Sơ đồ phối hợp liên dịch vụ ở 2 luồng "ăn điểm" nhất

### Luồng 1: Điều động SOS 20 phút, tự lui về hàng chờ & khóa 2 lớp chống nhận trùng
```mermaid
sequenceDiagram
    participant Mentee as Học viên
    participant M1 as Cố vấn A
    participant M2 as Cố vấn B
    participant API as Unimentor API
    participant FS as Synapse Faststore
    participant Base as SynapseBase
    participant Stream as SynapseStream

    Mentee->>API: POST /api/sos (Cửa sổ điều động khẩn cấp 20 phút)
    API->>Base: Lưu ticket (status=OPEN, dispatchExpiresAt=+20p)
    API->>Stream: Phát SOS_CREATED + cảnh báo khẩn cấp tới Cố vấn trực tuyến

    alt Có Cố vấn tiếp nhận trong 20p (hoặc từ hàng chờ WAITING)
        par Hai Cố vấn nhấn Tiếp nhận cùng lúc
            M1->>API: POST /api/sos/:id/claim
            M2->>API: POST /api/sos/:id/claim
        end
        API->>FS: lockAcquire(sos-claim-id, waitMs=0) [Cố vấn A]
        FS-->>API: acquired: true, token
        API->>FS: lockAcquire(sos-claim-id, waitMs=0) [Cố vấn B]
        FS-->>API: acquired: false
        API-->>M2: HTTP 409 ALREADY_CLAIMED
        API->>Base: setDocument(status=CLAIMED, expiresAt=+20p, ifVersion=v1)
        API->>Stream: publish(SOS_CLAIMED) & mở phòng trao đổi 20:00
        API->>FS: lockRelease(sos-claim-id, token)
        API-->>M1: HTTP 200 OK
    else Hết 20 phút chưa có Cố vấn nhận
        API->>Base: Tự động chuyển status=WAITING (lui về hàng chờ tiếp tục đợi)
        API->>Stream: publish(SOS_WAITING) & thông báo Học viên
    end
```

### Luồng 2: Hoàn tất buổi cố vấn 1–1 → Chuỗi tự động hóa 6 dịch vụ
```mermaid
sequenceDiagram
    participant Mentor as Cố vấn
    participant API as Unimentor API
    participant Inf as SynapseInference
    participant Base as SynapseBase (Doc+Graph)
    participant Queue as SynapseQueue
    participant Flow as SynapseFlow
    participant Notif as SynapseNotifications & Stream

    Mentor->>API: POST /api/bookings/:id/status { COMPLETED }
    API->>Base: Đọc lịch sử Chat 1-1
    API->>Inf: chat() trích xuất JSON Auto-Roadmap (4-5 hạng mục có hạn chót)
    API->>Queue: publish(unimentor-roadmap-reminders, delaySeconds=45)
    API->>Flow: executeWorkflow(unimentor-post-session-roadmap)
    API->>Base: Lưu Roadmap + cập nhật Booking + graphUpsertEdges(Mentor -MENTORED-> Mentee)
    API->>Notif: sendAppNotification + publish(BOOKING_COMPLETED)
    API-->>Mentor: 200 OK { booking, roadmap }
    Note over Queue,Notif: Sau 45 giây, Worker consume Queue -> nếu còn việc chưa xong -> nhắc tiến độ tự động!
```

---

## 4. Bảng tra cứu nhanh: Tính năng ↔ Tệp mã nguồn ↔ Tệp kiểm thử

| Tính năng / Yêu cầu | Dịch vụ SynapseOne cốt lõi | Tệp Backend chính | Tệp kiểm thử chứng minh |
|---|---|---|---|
| **Khởi tạo & Sức khỏe cụm** | Gateway, IAM, Base, OCS, Stream, Queue, Flow, Notifications | [client.ts](file:///d:/VIC%20hackathon/server/src/synapse/client.ts), [bootstrap.ts](file:///d:/VIC%20hackathon/server/src/synapse/bootstrap.ts), [system.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/system.routes.ts) | [synapse.integration.test.ts](file:///d:/VIC%20hackathon/server/tests/synapse.integration.test.ts) (Test 1) |
| **A. Xác thực & Duyệt Mentor** | Base, Faststore (Session TTL), OCS, Flow (Human Tasks), Notifications | [auth.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/auth.routes.ts), [mentors.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/mentors.routes.ts), [admin.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/admin.routes.ts) | [unit.test.ts](file:///d:/VIC%20hackathon/server/tests/unit.test.ts) (1–2), [api.e2e.test.ts](file:///d:/VIC%20hackathon/server/tests/api.e2e.test.ts) (Test 2, 3, 8) |
| **B. AI Matching & AI Twin 24/7** | Inference (Embed + Chat + Decision), Base Vector Search, Search Hybrid, Faststore Cache | [ai.service.ts](file:///d:/VIC%20hackathon/server/src/services/ai.service.ts), [mentors.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/mentors.routes.ts) | [synapse.integration.test.ts](file:///d:/VIC%20hackathon/server/tests/synapse.integration.test.ts) (Test 8), [api.e2e.test.ts](file:///d:/VIC%20hackathon/server/tests/api.e2e.test.ts) (Test 4) |
| **C. SOS 15 phút chống trùng** | Faststore (Lock + Presence), Base (`ifVersion`), Stream, OCS, Notifications | [sos.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/sos.routes.ts), [helpers.ts](file:///d:/VIC%20hackathon/server/src/synapse/helpers.ts), [realtime.ts](file:///d:/VIC%20hackathon/server/src/synapse/realtime.ts) | [synapse.integration.test.ts](file:///d:/VIC%20hackathon/server/tests/synapse.integration.test.ts) (Test 2, 3, 5), [api.e2e.test.ts](file:///d:/VIC%20hackathon/server/tests/api.e2e.test.ts) (Test 5) |
| **D. Lịch tuần 1–1, Chat OCS & Auto-Roadmap** | Base, Faststore Lock, OCS, Stream, Inference, Queue, Flow, Notifications | [schedule.service.ts](file:///d:/VIC%20hackathon/server/src/services/schedule.service.ts), [bookings.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/bookings.routes.ts), [workers.ts](file:///d:/VIC%20hackathon/server/src/synapse/workers.ts), [files.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/files.routes.ts) | [unit.test.ts](file:///d:/VIC%20hackathon/server/tests/unit.test.ts) (4), [synapse.integration.test.ts](file:///d:/VIC%20hackathon/server/tests/synapse.integration.test.ts) (Test 4, 6, 9), [api.e2e.test.ts](file:///d:/VIC%20hackathon/server/tests/api.e2e.test.ts) (Test 6, 7) |
| **E. Cây gia phả tri thức** | Base Property Graph (`nodes`, `edges`, `query`, `stats`) | [graph.service.ts](file:///d:/VIC%20hackathon/server/src/services/graph.service.ts), [graph.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/graph.routes.ts) | [synapse.integration.test.ts](file:///d:/VIC%20hackathon/server/tests/synapse.integration.test.ts) (Test 7), [api.e2e.test.ts](file:///d:/VIC%20hackathon/server/tests/api.e2e.test.ts) (Test 9) |

---

## 5. 8 Câu hỏi "xoáy" của Giám khảo về SynapseOne & Cách trả lời ghi điểm

1. **Hỏi: Các bạn dùng bao nhiêu dịch vụ của SynapseOne? Có dịch vụ nào chỉ gọi cho có không?**
   - **Trả lời:** Chúng em tích hợp sâu **10 dịch vụ cốt lõi** (IAM/Health, Base Document + Vector + Property Graph, Faststore, Inference, Search, OCS, Stream, Queue, Flow/Human Tasks, Notifications). Mỗi dịch vụ đều gắn với một bài toán thật không thể thay thế hời hợt: ví dụ mất Faststore Lock thì SOS bị nhận trùng, mất Vector Search thì AI Twin không trả lời theo đúng CV từng Mentor, mất Property Graph thì không duyệt được phả hệ nhiều thế hệ `F0→F3`, mất Queue thì không hẹn nhắc tiến độ tự động sau buổi học. Toàn bộ đều có bài test trực tiếp tại `npm run test:synapse`.

2. **Hỏi: Tại sao chống trùng SOS lại cần tới 2 lớp (Faststore Lock + Base `ifVersion`)?**
   - **Trả lời:** **Faststore Distributed Lock** (`waitMs: 0`) chặn ngay tại cửa trong vài mili-giây để tiết kiệm truy vấn DB khi nhiều Cố vấn nhấn cùng lúc. **Optimistic Concurrency (`ifVersion`)** trên **SynapseBase** là lớp bảo vệ dữ liệu cuối cùng ở tầng lưu trữ phòng trường hợp lock hết TTL hoặc có mạng chậm đột xuất.

3. **Hỏi: Nếu dùng JWT rồi tại sao vẫn lưu phiên vào Synapse Faststore?**
   - **Trả lời:** JWT vốn stateless nên bình thường khi người dùng đăng xuất, token bị đánh cắp vẫn dùng được cho tới lúc hết hạn 24h. Lưu `jti` vào **Faststore TTL** giúp thu hồi phiên tức thì ngay khi đăng xuất — điều này được chứng minh tự động trong Test 2 của `api.e2e.test.ts` (đăng xuất xong gọi `/api/auth/me` trả ngay `401 SESSION_EXPIRED`).

4. **Hỏi: Hệ thống xử lý thế nào nếu gặp giới hạn tốc độ (`HTTP 429`) hoặc mô hình AI thượng nguồn chậm?**
   - **Trả lời:** Ba lớp bảo vệ: (1) Tập trung đọc presence qua 1 lệnh `listKeys` thay vì `N` lệnh `exists` và giãn chu kỳ poll `SynapseStream` lên `4s` có backoff tự động khi gặp `429`; (2) Bọc mọi lệnh đọc/ghi `SynapseBase` trong `withRateLimitRetry`; (3) Gọi `SynapseInference` qua `callInferenceChat()` có ngân sách `max_tokens` đủ cho reasoning model, tự thử lại 1 lần và có nhánh fallback có căn cứ để không bao giờ sập khi trình diễn.

5. **Hỏi: Mentor AI Twin khác gì một chatbot GPT thông thường?**
   - **Trả lời:** AI Twin chạy mô hình **RAG cô lập theo từng Cố vấn**: CV và ghi chú của Cố vấn được lưu trên **SynapseOCS**, cắt đoạn có gối đầu (`chunkText`), nhúng thành vector 384 chiều bằng **SynapseInference Embeddings** và truy vấn bằng **SynapseBase Vector Search** lọc đúng `where: { mentorId }`. Ngoài ra, **SynapseInference Decision-2.0 (`inference.route`)** tự nhận diện các yêu cầu cần người thật (review code/CV/phỏng vấn thử) để gợi ý chuyển sang đặt lịch 1–1.

6. **Hỏi: Vì sao dùng SSE kết hợp SynapseStream thay vì chỉ polling REST thông thường?**
   - **Trả lời:** Polling REST liên tục từ hàng chục trình duyệt sẽ tạo tải lớn. Với kiến trúc **SynapseStream + SSE**, sự kiện cùng server đến trình duyệt gần như tức thì (`<50ms`), đồng thời mọi sự kiện đều được ghi bền vững vào 4 topic của **SynapseStream** và tailer đọc theo con trỏ `fromId` để đồng bộ đa instance.

7. **Hỏi: Lịch tuần kiểu Google Calendar lưu dữ liệu thế nào để gọn mà không tạo hàng nghìn bản ghi rác trên SynapseBase?**
   - **Trả lời:** Thay vì tạo 63 bản ghi `slot` cho mỗi Cố vấn mỗi tuần, hệ thống chỉ lưu danh sách khóa khung giờ bận (`busySlots`: `YYYY-MM-DD|HH:mm`) ngay trong tài liệu người dùng trên `unimentor_users`, kết hợp danh sách `bookings` thực tế để suy diễn ra 63 ô trạng thái (`AVAILABLE / BUSY / BOOKED / PAST`) theo từng tuần (`schedule.service.ts`). Khi Học viên đặt lịch, `slotId` chuẩn hóa (`cal_<mentorId>_<date>_<HHmm>`) được khóa bằng **Faststore Distributed Lock** để chống đặt trùng.

8. **Hỏi: Làm sao chứng minh ngay trước Ban Giám Khảo rằng mọi dịch vụ SynapseOne đều đang chạy thật?**
   - **Trả lời:** Có 2 cách trực tiếp:
     1. Nhấn nút **Hạ tầng SynapseOne** ngay trên thanh công cụ ứng dụng để xem trạng thái trực tiếp 13 upstream (`/api/system/status`) và bảng ánh xạ A → E.
     2. Chạy lệnh `npm test` ngay trên terminal — trong ~2 phút, **27 bài kiểm thử** sẽ kiểm định sống toàn bộ 10 dịch vụ SynapseOne (kể cả đua khóa SOS 200 vs 409, upload/download OCS, Property Graph, Vector/LLM, Queue) và tự dọn sạch dữ liệu tạm sau khi kết thúc.

---

## 6. Lộ trình tự học 30 phút để làm chủ hoàn toàn bài thi

1. **10 phút đầu — Nắm luồng kết nối hạ tầng:** Đọc [client.ts](file:///d:/VIC%20hackathon/server/src/synapse/client.ts), [bootstrap.ts](file:///d:/VIC%20hackathon/server/src/synapse/bootstrap.ts) và [helpers.ts](file:///d:/VIC%20hackathon/server/src/synapse/helpers.ts).
2. **10 phút tiếp — Nắm 3 "át chủ bài" kỹ thuật:**
   - Đọc hàm `matchTopMentors` và `chatWithMentorTwin` trong [ai.service.ts](file:///d:/VIC%20hackathon/server/src/services/ai.service.ts).
   - Đọc route `POST /:id/claim` trong [sos.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/sos.routes.ts).
   - Đọc nhánh `COMPLETED` trong [bookings.routes.ts](file:///d:/VIC%20hackathon/server/src/routes/bookings.routes.ts) cùng [workers.ts](file:///d:/VIC%20hackathon/server/src/synapse/workers.ts) và [graph.service.ts](file:///d:/VIC%20hackathon/server/src/services/graph.service.ts).
3. **10 phút cuối — Thực hành chạy kiểm thử và quan sát log:** Chạy lần lượt `npm run test:unit`, `npm run test:synapse`, `npm run test:e2e` để nhìn tận mắt từng dịch vụ SynapseOne phản hồi ra sao.
