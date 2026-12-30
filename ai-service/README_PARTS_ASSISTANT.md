# AI Parts Assistant — Mekong Auto 3S

## 1. Tổng quan & Các thay đổi quan trọng

**AI Parts Assistant** là trợ lý tra cứu phụ tùng **chỉ đọc (read-only)** gồm 2 phần cô lập, mặc định tắt (`PARTS_ASSISTANT_ENABLED=false`) để không ảnh hưởng Lead Scoring hay các luồng hiện có:

1. **Backend AI (`ai-service/app/parts_assistant/`):**
   - Tách độc lập hoàn toàn với Lead Scoring (`rf-clean-v2`), chỉ gắn 2 dòng `include_router` vào `ai-service/app/main.py`.
   - Không kết nối trực tiếp PostgreSQL, không cài thêm thư viện ngoài `ai-service/requirements.txt` (dùng trực tiếp `httpx.AsyncClient` cho cả `parts-service` và LLM API chuẩn OpenAI Chat Completions).
   - Cung cấp **11 tool `GET` chỉ đọc** (danh mục, chi tiết, tồn kho, cảnh báo tồn thấp, **đề xuất đặt hàng OEM**, phụ tùng thay thế, và **tra cứu phụ tùng / kiểm tra đủ hàng / backorder theo Job Card**), bộ lọc `sanitizer` loại bỏ `unitCost`, `notes`, `issuedBy`, `createdBy`, chạy song song nhiều tool call cùng lượt qua `asyncio.gather`, bộ nhớ hội thoại đa lượt có sliding TTL, rate limiter theo từng người dùng và audit log an toàn.
   - Hỗ trợ cả **OpenAI** (tự bỏ `temperature` với model reasoning `o1`/`o3`/`o4`/`gpt-5`) lẫn provider tương thích OpenAI Chat Completions như **Groq** (`llama-3.3-70b-versatile`), tự xử lý `arguments` rỗng thành `{}` cho tool không có tham số bắt buộc và log `http_status` + `error_code` an toàn khi LLM trả lỗi.

2. **Giao diện Staff Portal (`frontend/apps/staff-portal/`):**
   - Thêm API client `parts-assistant-api.ts`, hook `use-parts-assistant.ts` và UI `PartsAssistantDrawer.tsx` + `PartsAssistantMessageList.tsx` + `PartsAssistantMarkdown.tsx` (dùng lại `@mekong/ui` `Drawer`, render Markdown an toàn không dùng `dangerouslySetInnerHTML`, hiển thị badge nguồn dữ liệu tra cứu tiếng Việt, nút **Sao chép** và nút **Thử lại** khi lỗi tạm thời).
   - Gắn gọn 2 dòng `<PartsAssistantDrawer />` vào `src/layouts/StaffLayout.tsx` (không sửa `parts-routes.tsx` hay 10 trang `pages/parts/*`) để giữ nguyên phiên hội thoại khi nhân viên chuyển trang.
   - Chỉ hiển thị cho **4 role tác nghiệp**: `WAREHOUSE_STAFF`, `TECHNICIAN`, `SERVICE_ADVISOR`, `WARRANTY_SPECIALIST` (và tự ẩn nếu `PARTS_ASSISTANT_ENABLED=false` hoặc nhận `503`).
   - Cập nhật `frontend/apps/staff-portal/vite.config.ts` (`createStaffProxy`): giữ nguyên toàn bộ proxy `/api/staff-workshop` (`attachBasicAuth`) của team Workshop và thêm key `/api/v1/ai` song song cho môi trường dev cục bộ, kèm test tích hợp trên Vite server thật (`frontend/apps/staff-portal/vite-proxy.test.ts`).

---

## 2. Luồng hoạt động tổng thể (End-to-End Flow)

```mermaid
sequenceDiagram
    actor User as Nhân viên (4 role được phép)
    participant UI as Staff Portal (PartsAssistantDrawer)
    participant GW as API Gateway (:8080)
    participant AI as ai-service (:8000)
    participant LLM as OpenAI / Groq API
    participant Parts as parts-service (:8085)

    User->>UI: Đăng nhập & mở trang Staff Portal
    UI->>UI: Kiểm tra role thuộc allowlist (4 role)
    UI->>GW: GET /api/v1/ai/parts-assistant/health + Bearer JWT
    GW->>AI: Xác thực RS256 JWT, xóa X-User-Id giả, gắn X-User-Id thật
    AI-->>UI: 200 { status: "UP", enabled: true/false }
    Note over UI: enabled=false hoặc lỗi → tự ẩn nút hoàn toàn

    User->>UI: Gửi câu hỏi (tối đa 2000 ký tự)
    UI->>GW: POST /api/v1/ai/parts-assistant/chat { message, conversation_id? }
    GW->>AI: Forward Authorization + X-User-Id thật
    AI->>AI: 1. require_enabled (503 nếu tắt)<br/>2. enforce_rate_limit (429 nếu >20 req/phút/user)<br/>3. Nạp lịch sử từ ConversationMemoryStore theo (owner_key, conversation_id)

    loop Tối đa max_tool_iterations=5 vòng, tối đa 8 tool/lượt
        AI->>LLM: POST /chat/completions (system prompt + lịch sử + 11 tool schema GET)
        alt LLM yêu cầu gọi tool
            LLM-->>AI: tool_calls (chỉ cho phép tên đã register & bind)
            AI->>Parts: GET /api/v1/parts/... + Bearer JWT gốc của user (timeout 10s, song song trong cùng lượt, không retry)
            Parts-->>AI: ApiResponse / PageResponse hoặc 401/403/404/429/5xx
            AI->>AI: Sanitizer lọc allowlist (bỏ unitCost, notes, issuedBy, createdBy; cắt tối đa 20 mục)<br/>Lỗi → data=None + status chuẩn (không thành list rỗng)
            AI->>AI: Ghi audit log parts_assistant_tool_call (chỉ metadata, không PII/token)
        else LLM trả câu trả lời cuối
            LLM-->>AI: answer tiếng Việt
        end
    end

    AI->>AI: Chỉ lưu lượt user+assistant vào RAM khi status="ok"<br/>Ghi audit log parts_assistant_chat
    AI-->>UI: 200 { conversation_id, answer, status, tools_used }
    UI-->>User: Render Markdown an toàn + badge nguồn tra cứu + giữ conversation_id cho lượt sau
```

### Chi tiết các chặng quan trọng trong luồng
1. **Khởi tạo trên UI (`usePartsAssistant`):**
   - Nếu user không thuộc 4 role được phép (`WAREHOUSE_STAFF`, `TECHNICIAN`, `SERVICE_ADVISOR`, `WARRANTY_SPECIALIST`), hook không gọi `/health` và component trả `null`.
   - Nếu thuộc 4 role, UI gọi `GET /health` (`staleTime: 60s`, timeout `5s`, `retry: false`). Chỉ hiện nút nổi **Trợ lý phụ tùng** khi `enabled === true`.
   - Nếu `user.id` đổi phiên, component unmount, hoặc người dùng bấm **Hội thoại mới**, hook lập tức `abort()` request đang chạy và xóa sạch `messages` + `conversationId`.
2. **Bảo vệ đầu vào ở `ai-service` (`router.py` → `orchestrator.py`):**
   - `require_enabled` → `enforce_rate_limit` chạy **trước** khi khởi tạo `PartsApiClient`/`OpenAIProvider` (không lãng phí socket/HTTP client khi tính năng tắt hoặc bị chặn `429`).
   - `ChatRequest` đặt `extra="forbid"`, chặn `message` rỗng / > 2000 ký tự và `conversation_id` > 128 ký tự hoặc chứa ký tự điều khiển.
3. **Vòng lặp Tool Calling có trần (`orchestrator.py`):**
   - Chỉ xuất JSON schema cho các tool `GET` đã bind trong `ToolRegistry`.
   - Mỗi lượt chat tối đa `max_tool_iterations` (mặc định `5`) vòng gọi LLM và tối đa `8` lần gọi tool. Ở vòng cuối cùng, nếu LLM vẫn yêu cầu gọi tool thì dừng ngay mà không thực thi thêm, trả `status="max_tool_calls_reached"`.
   - Khi LLM gặp lỗi (`llm_timeout`, `llm_rate_limited`, `llm_unavailable`, `llm_error`), không lưu lượt lỗi vào `ConversationMemoryStore` để tránh hỏng ngữ cảnh lượt sau.
4. **Đường đi tới `parts-service` (`parts_client.py` + `sanitizer.py`):**
   - `access_token` là tham số keyword bắt buộc của từng method (không lưu trong singleton/client/memory).
   - Từ chối path traversal (`.` / `..` / ký tự điều khiển) trên `part_number`, giới hạn `size <= 20`, không tự phân trang hay gọi dây chuyền nhiều API.
   - `sanitizer.py` lọc theo allowlist trước khi gửi cho LLM: luôn loại `unitCost` (giá vốn) và `notes` (ghi chú nội bộ).

---

## 3. Biến môi trường & Hỗ trợ LLM Provider

| Biến | Mặc định | Mô tả |
| :--- | :--- | :--- |
| `PARTS_ASSISTANT_ENABLED` | `auto` | Chế độ bật/tắt (`auto`: tự bật khi có đủ `OPENAI_API_KEY` + `OPENAI_MODEL`, tắt an toàn khi thiếu key; `true`: bật cưỡng bức; `false`: tắt cứng trả `503` và UI tự ẩn nút). |
| `PARTS_SERVICE_URL` | `http://localhost:8085` | Origin HTTP/HTTPS của `parts-service` (Docker: `http://parts-service:8085`). |
| `PARTS_API_TIMEOUT_SECONDS` | `10` | Timeout (giây) mỗi request tới `parts-service`. |
| `OPENAI_BASE_URL` | `https://api.groq.com/openai/v1` | Endpoint chuẩn OpenAI Chat Completions (Groq: `https://api.groq.com/openai/v1`). |
| `OPENAI_MODEL` | *(rỗng)* | Tên model (Groq free tier: `openai/gpt-oss-20b`). |
| `OPENAI_API_KEY` | *(rỗng)* | API key LLM. Để trống (hoặc thiếu model) sẽ trả `status="placeholder"` an toàn. |
| `OPENAI_TIMEOUT_SECONDS` | `30` | Timeout (giây) mỗi lượt gọi LLM. |
| `PARTS_ASSISTANT_MAX_TOOL_ITERATIONS` | `5` | Số vòng gọi LLM tối đa mỗi lượt chat (`1..10`). |
| `PARTS_ASSISTANT_RATE_LIMIT_PER_MINUTE` | `20` | Giới hạn số request/phút theo từng `owner_key` (`429` khi vượt). |
| `PARTS_ASSISTANT_REDIS_URL` | *(rỗng; Docker: `redis://redis:6379/0`)* | URL Redis (`redis://` / `rediss://`) dùng chung cho Conversation Memory & Rate Limiter đa worker; để trống dùng RAM, tự fallback về RAM nếu Redis gián đoạn. |
| `CONVERSATION_TTL_SECONDS` | `1800` | Sliding TTL (giây) của phiên hội thoại. |
| `MAX_CONVERSATION_MESSAGES` | `20` | Số tin nhắn tối đa giữ lại cho mỗi phiên hội thoại. |

Biến môi trường phía **Frontend Staff Portal** (tùy chọn):
- `VITE_AI_API_URL`: mặc định bỏ trống → gọi qua API Gateway (`env.authApiUrl`, tức `http://localhost:8080`). Khi dev cục bộ không qua Gateway, đặt `VITE_AI_API_URL="/"` để đi qua Vite dev proxy `/api/v1/ai`.
- `AI_PROXY_TARGET`: mặc định `http://127.0.0.1:8000` (chỉ dùng trong `vite dev` server proxy).

---

## 4. Hợp đồng API (Frontend ↔ API Gateway ↔ AI Service)

Prefix: `/api/v1/ai/parts-assistant` (đi qua route `/api/v1/ai/**` và `JwtAuthGatewayFilter` của `api-gateway`).

### `GET /api/v1/ai/parts-assistant/health`
Response (`200 OK`):
```json
{
  "status": "UP",
  "enabled": false,
  "llm_configured": false,
  "state_backend": "memory"
}
```

### `POST /api/v1/ai/parts-assistant/chat`
Headers:
- `Authorization: Bearer <jwt>` (bắt buộc khi gọi qua Gateway và khi tool gọi `parts-service`; chỉ truyền per-request).
- `X-User-Id: <uuid>` *(API Gateway tự strip header từ client và gắn lại từ JWT để cô lập bộ nhớ/rate limit ngay cả khi refresh token)*.

Request body (`extra="forbid"`):
```json
{
  "message": "Tìm phụ tùng lọc gió và kiểm tra tồn kho, vị trí kho",
  "conversation_id": "optional-session-id-max-128-chars"
}
```

Response (`200 OK`):
```json
{
  "conversation_id": "550e8400-e29b-41d4-a716-446655440000",
  "answer": "Hiện kho có lọc gió động cơ (`PT-AF-001`)...",
  "status": "ok",
  "tools_used": ["search_parts", "check_inventory"]
}
```
Giá trị `status`: `ok`, `placeholder`, `llm_not_configured`, `llm_timeout`, `llm_rate_limited`, `llm_unavailable`, `llm_error`, `max_tool_calls_reached`.
Trường `tools_used` liệt kê theo thứ tự (đã khử trùng lặp) các tool đọc hợp lệ đã thực thi trong lượt đó để UI hiển thị badge nguồn dữ liệu.

Mã lỗi HTTP:
- `503`: `PARTS_ASSISTANT_ENABLED=false` (UI nhận `503` sẽ tự cập nhật cache health thành `enabled: false` và ẩn Drawer).
- `429`: vượt `PARTS_ASSISTANT_RATE_LIMIT_PER_MINUTE`.
- `422`: payload rỗng, quá 2000 ký tự, `conversation_id` không hợp lệ hoặc chứa field thừa.

---

## 5. 11 Tool đọc & Ma trận phân quyền thực tế (RBAC)

| Tool | Endpoint `parts-service` | Dữ liệu nhạy cảm bị lọc |
| :--- | :--- | :--- |
| `search_parts` | `GET /api/v1/parts` | — (`size <= 20`) |
| `get_part_by_id` | `GET /api/v1/parts/{id}` | Bỏ `unitCost` |
| `get_part_by_code` | `GET /api/v1/parts/code/{partNumber}` | Bỏ `unitCost` |
| `check_inventory` | `GET /api/v1/parts/inventory` | — (`size <= 20`) |
| `list_low_stock_parts` | `GET /api/v1/parts/inventory/low-stock` | — (`size <= 20`) |
| `list_reorder_suggestions` | `GET /api/v1/parts/inventory/reorder-suggestions` | — (`size <= 20`, không có `unitCost`) |
| `list_substitutes_by_id` | `GET /api/v1/parts/{partId}/substitutes` | Bỏ `notes` |
| `get_substitutes` | `GET /api/v1/parts/code/{partNumber}/substitutes` | Bỏ `notes` |
| `get_job_card_parts` | `GET /api/v1/parts/job-cards/{jobCardId}` | Bỏ `issuedBy` (cắt tối đa 20 mục) |
| `preview_job_card_parts` | `GET /api/v1/parts/job-cards/{jobCardId}/preview` | Thuần đọc, không sửa tồn kho (cắt tối đa 20 mục) |
| `get_job_card_backorders` | `GET /api/v1/parts/job-cards/{jobCardId}/backorders` | Bỏ `createdBy`, `poItemId`, `targetPartRequestId` |

### Đối chiếu phân quyền giữa Staff Portal UI, `ai-service` router và `backend/parts-service/SecurityConfig.java`

- **Server-side RBAC fail-closed tại `ai-service` ([router.py](app/parts_assistant/api/router.py)):** Cả `GET /api/v1/ai/parts-assistant/health` và `POST /api/v1/ai/parts-assistant/chat` đều kiểm tra header `X-User-Roles` do `api-gateway` gắn sau khi xác thực RS256 JWT (Gateway đã xóa mọi `X-User-Roles` giả mạo từ client). Chỉ 4 role bên dưới được phép truy cập; mọi role khác (kể cả thiếu/rỗng header) đều bị từ chối **`403 Forbidden`** ngay trước khi kiểm tra feature flag, rate limit hay mở client LLM/Parts.

| Role trên Staff Portal | Thấy nút UI? | `ai-service` RBAC (`X-User-Roles`) | Gợi ý nhanh hiển thị | Khi `parts.security.enabled=true` trên `parts-service` |
| :--- | :---: | :---: | :--- | :--- |
| `WAREHOUSE_STAFF` (Thủ kho phụ tùng) | Có | **Cho phép (200)** | Đủ 4 gợi ý (gồm tồn thấp & đề xuất đặt hàng OEM) | Dùng đủ **11/11 tool** |
| `SERVICE_ADVISOR` (Cố vấn dịch vụ) | Có | **Cho phép (200)** | Đủ 4 gợi ý (gồm tồn thấp & đề xuất đặt hàng OEM) | Dùng đủ **11/11 tool** |
| `TECHNICIAN` (Kỹ thuật viên) | Có | **Cho phép (200)** | Nhóm danh mục, mã thay thế, bảo hành (không hiện gợi ý tồn thấp/đặt hàng) | Dùng được **8/11 tool** (3 danh mục + 2 mã thay thế + **3 tool Job Card**); 3 tool `/inventory/**` trả `403 PERMISSION_DENIED` |
| `WARRANTY_SPECIALIST` (Chuyên viên bảo hành) | Có | **Cho phép (200)** | Nhóm danh mục, bảo hành & giá bán | Dùng được **8/11 tool** (3 danh mục + 2 mã thay thế + **3 tool Job Card** theo quyền tối thiểu); 3 tool `/inventory/**` và mọi thao tác ghi đều trả `403 PERMISSION_DENIED` |
| Các role khác (`CAR_SALES_STAFF`, `FINANCE_CASHIER`, `GENERAL_MANAGER`, `CUSTOMER`, ...) | Không | **Chặn cứng (`403`)** | — | Bị chặn ngay tại `ai-service` trước khi gọi LLM hoặc `parts-service` |

---

## 6. Những điều cần lưu ý quan trọng

1. **Bảo mật & Bí mật cấu hình:**
   - **Tuyệt đối không** lưu `OPENAI_API_KEY` vào `.env.example`, code hay `docker-compose.yml`. Cục bộ đặt tại `ai-service/.env`, môi trường Docker đặt tại `devops/docker/.env` (cả hai đều đã có trong `.gitignore`).
   - `ai-service` **không tự xác minh chữ ký JWT** (giả định kiến trúc đã chốt: `api-gateway` và `parts-service` chịu trách nhiệm xác thực JWT & RBAC; ở dev `docker-compose.yml` bind giới hạn `127.0.0.1:8000:8000`, trên Azure `docker-compose.server.yml` xóa toàn bộ host port bằng `ports: !reset []` để chỉ đi qua Caddy → `api-gateway`).
   - Không bao giờ biến lỗi `401`/`403`/`404`/`429`/`5xx`/timeout thành danh sách rỗng (`data=None` luôn được giữ nguyên); không tiết lộ `unitCost` hay `notes` cho LLM; audit log chỉ lưu hash rút gọn `owner`, không ghi JWT/key/nội dung chat.
2. **Lưu trạng thái đa worker qua Redis + Fallback RAM:**
   - Khi cấu hình `PARTS_ASSISTANT_REDIS_URL` (mặc định Docker Compose trỏ `redis://redis:6379/0`), `RedisConversationMemoryStore` lưu lịch sử hội thoại bằng transaction Redis `LIST` (`RPUSH` + `LTRIM` + `EXPIRE`) và `RedisSlidingWindowRateLimiter` thực thi cửa sổ trượt nguyên tử bằng Lua script trên Redis `ZSET` — hỗ trợ mở rộng ngang nhiều worker/replica và giữ phiên qua lần restart `ai-service`.
   - Khi chạy local không có Redis (hoặc Redis tạm gián đoạn), hệ thống tự động fallback an toàn về `ConversationMemoryStore` / `SlidingWindowRateLimiter` trong RAM có giới hạn dung lượng.
3. **Bẫy tiền lệ ở `ai-service/app/main.py`:**
   - Global `@app.exception_handler(HTTPException)` chạy `_sanitize_json_value(exc.detail)` để chuẩn hóa an toàn giá trị không hữu hạn (`NaN`/`Inf`).
4. **Cổng & CORS khi phát triển cục bộ:**
   - `ai-service` không tự bật `CORSMiddleware` và áp dụng **RBAC fail-closed theo header `X-User-Roles`**, nên Staff Portal ở môi trường dev/staging/Azure cần đi qua `api-gateway:8080` (đã có CORS cho `localhost:5174`, xác thực RS256 JWT và gắn `X-User-Id`/`X-User-Roles`).
   - Nếu gọi trực tiếp `uvicorn` cục bộ (CLI/Postman không qua Gateway), phải gửi kèm header `X-User-Roles: WAREHOUSE_STAFF` (hoặc một trong 4 role được phép); mọi request thiếu/rỗng `X-User-Roles` (kể cả qua Vite dev proxy bỏ qua Gateway) sẽ bị từ chối `403 Forbidden`.
   - `vite.config.ts` vẫn giữ cấu hình dev proxy `/api/staff-workshop` song song `/api/v1/ai` (cùng test `vite-proxy.test.ts`), nhưng chỉ nên trỏ `AI_PROXY_TARGET` qua `api-gateway:8080` khi dùng trên trình duyệt.
5. **Trạng thái nghiệm thu:**
   - Đã kiểm chứng tự động (BE unit/mock + FE Vitest + Vite server thật) **và kiểm thử E2E live trên cụm Docker thật** (`Identity → API Gateway → AI Service [Redis] → Parts Service [PARTS_SECURITY_ENABLED=true] → PostgreSQL 6.001 phụ tùng + Groq LLM`) bằng [scripts/smoke_e2e_live.py](scripts/smoke_e2e_live.py).

---

## 7. Kiểm thử & Chạy cục bộ (Windows PowerShell)

### Chạy kiểm thử Backend (`ai-service`)
```powershell
cd ai-service
.\.venv312\Scripts\python.exe -m compileall -q app/parts_assistant tests
.\.venv312\Scripts\pytest.exe tests/ -v
```
*(Kết quả đã xác minh: **294/294 passed** — gồm cả Lead Scoring v2 `rf-clean-v2`, 11 tool AI Parts Assistant, server-side RBAC `X-User-Roles`, fail-closed `AI_INTERNAL_API_KEY`, Redis/fallback và offload `asyncio.to_thread`.)*

### Chạy kiểm thử & build Frontend (`frontend`)
```powershell
cd frontend
npm test
npx eslint apps/staff-portal/vite.config.ts apps/staff-portal/vite-proxy.test.ts apps/staff-portal/src/layouts/StaffLayout.tsx apps/staff-portal/src/features/parts/index.ts apps/staff-portal/src/features/parts/services/parts-assistant-api.ts apps/staff-portal/src/features/parts/hooks/use-parts-assistant.ts apps/staff-portal/src/features/parts/components/PartsAssistantDrawer.tsx apps/staff-portal/src/features/parts/components/PartsAssistantMessageList.tsx apps/staff-portal/src/features/parts/__tests__/parts-assistant-api.test.ts apps/staff-portal/src/features/parts/__tests__/parts-assistant-drawer.test.tsx
npm run build --workspace=apps/staff-portal
```
*(Kết quả đã xác minh: **51/51 file, 336/336 tests passed** gồm 5/5 `vite-proxy.test.ts` và 25/25 test AI Parts Assistant; ESLint 0 lỗi; `tsc --noEmit && vite build` xanh.)*

### Chạy cục bộ với file `ai-service/.env` (đã gitignore)
1. Tạo `ai-service/.env` (copy từ `ai-service/.env.example`, điền key OpenAI hoặc Groq).
2. Khởi chạy `ai-service` (dùng `--env-file .env`, không lưu key trong lệnh hay Git):
```powershell
cd ai-service
.\.venv312\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --env-file .env
```
3. Khởi chạy Staff Portal (đi qua `api-gateway:8080` mặc định để Gateway gắn `X-User-Id`/`X-User-Roles` từ RS256 JWT):
```powershell
cd frontend
npm run dev:staff
```
*(Nếu test tay trực tiếp tới `http://127.0.0.1:8000/api/v1/ai/parts-assistant/*` không qua Gateway, cần truyền thêm header `X-User-Roles: WAREHOUSE_STAFF`.)*

---

## 8. Nhật ký thay đổi trên nhánh `feature/ai-parts-assistant`

- **2026-12-20 (`fc89cdae`):** Bước 1–3 — Khởi tạo module `parts_assistant`, feature flag `PARTS_ASSISTANT_ENABLED=false`, `PartsApiClient`, `ToolRegistry` chỉ đọc và `sanitizer` loại `unitCost`/`notes`.
- **2026-12-20 (`b4bab10b`):** Bước 4 — Xuất JSON schema tool cho LLM, thêm `ConversationMemoryStore` (sliding TTL, cô lập theo owner), `OpenAIProvider` qua `httpx` và vòng lặp Tool Calling có trần.
- **2026-12-20 (`7c6082b7`):** Bước 5 — Bind đủ 7/7 tool đọc (thêm `list_low_stock_parts`, `list_substitutes_by_id`), thêm `SlidingWindowRateLimiter`, audit log có cấu trúc và tài liệu ban đầu.
- **2026-12-20 (`7bf1f7be`):** Bước 6 — Vá tương thích LLM (tự bỏ `temperature` với model reasoning `o1`/`o3`/`o4`/`gpt-5`, coi `arguments_raw` rỗng là `{}`, trích `error_code` an toàn trên log `WARNING`), kiểm chứng smoke TCP + live Groq (`llama-3.3-70b-versatile`).
- **2026-12-20 (`a7e38ef0`):** Bước 7 — Thêm UI `PartsAssistantDrawer` trên Staff Portal gắn qua `StaffLayout.tsx` cho 4 role (`WAREHOUSE_STAFF`, `TECHNICIAN`, `SERVICE_ADVISOR`, `WARRANTY_SPECIALIST`), dev proxy `/api/v1/ai` và 25 unit test FE.
- **2026-12-20 (`f4abb711`):** Bước 8 — Đồng bộ `origin/develop` (`1b0e6a8a`, chứa Lead Scoring v2 `rf-clean-v2` và proxy Workshop), giữ nguyên `/api/staff-workshop` song song `/api/v1/ai` trong `createStaffProxy` và bổ sung 5 test TDD trên Vite dev server thật (`vite-proxy.test.ts`).
- **2026-12-23 (`1fc1cda2`):** Bước 9 (Refactor) — Clean code BE + FE: tách helper `_normalization.py`, rút gọn `orchestrator.chat()` với thực thi song song `asyncio.gather`, khóa `follow_redirects=False`, map `llm_not_configured`, gom bảng lỗi HTTP và bỏ lặp reset/abort trên FE.
- **2026-12-23 (Mở rộng A + B + D):** Thêm 4 tool `GET` chỉ đọc (`list_reorder_suggestions`, `get_job_card_parts`, `preview_job_card_parts`, `get_job_card_backorders`), metadata `tools_used` trong `ChatResponse`, cùng nâng cấp Drawer UI (`PartsAssistantMarkdown.tsx` an toàn không XSS, badge nguồn tra cứu tiếng Việt, nút **Sao chép** và nút **Thử lại**).
