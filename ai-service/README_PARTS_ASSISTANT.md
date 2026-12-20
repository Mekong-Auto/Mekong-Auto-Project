# AI Parts Assistant — Mekong Auto 3S

## 1. Tổng quan
**AI Parts Assistant** là module trợ lý tra cứu phụ tùng **chỉ đọc (read-only)** nằm cô lập trong `ai-service/app/parts_assistant/`. Module không ảnh hưởng tới Lead Scoring, không tự kết nối PostgreSQL, và không cài thêm thư viện ngoài `ai-service/requirements.txt` (sử dụng trực tiếp `httpx` có sẵn để gọi `parts-service` và OpenAI API).

---

## 2. Biến môi trường
| Biến | Mặc định | Mô tả |
| :--- | :--- | :--- |
| `PARTS_ASSISTANT_ENABLED` | `false` | Bật/tắt chức năng. Khi `false`, `POST /chat` trả `503` và không mở client HTTP. |
| `PARTS_SERVICE_URL` | `http://localhost:8085` | Origin HTTP/HTTPS của `parts-service`. |
| `PARTS_API_TIMEOUT_SECONDS` | `10` | Timeout (giây) mỗi request tới `parts-service`. |
| `OPENAI_API_KEY` | *(rỗng)* | API key OpenAI (để trống sẽ trả `status="placeholder"` an toàn). |
| `OPENAI_MODEL` | *(rỗng)* | Tên model OpenAI (vd: `gpt-4o-mini`). |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Origin API tương thích OpenAI Chat Completions. |
| `OPENAI_TIMEOUT_SECONDS` | `30` | Timeout (giây) mỗi lượt gọi OpenAI. |
| `PARTS_ASSISTANT_MAX_TOOL_ITERATIONS` | `5` | Số vòng gọi LLM tối đa mỗi lượt chat (`1..10`). |
| `PARTS_ASSISTANT_RATE_LIMIT_PER_MINUTE` | `20` | Giới hạn số request/phút theo từng người dùng (`429` khi vượt). |
| `CONVERSATION_TTL_SECONDS` | `1800` | Thời gian sống (sliding TTL) của phiên hội thoại trong RAM. |
| `MAX_CONVERSATION_MESSAGES` | `20` | Số tin nhắn tối đa giữ lại cho mỗi phiên hội thoại. |

---

## 3. Hợp đồng API (cho Frontend & API Gateway)
Tất cả endpoint nằm dưới prefix `/api/v1/ai/parts-assistant` (đi qua route `/api/v1/ai/**` và `JwtAuthGatewayFilter` của `api-gateway`).

### `GET /api/v1/ai/parts-assistant/health`
Response (`200 OK`):
```json
{
  "status": "UP",
  "enabled": false
}
```

### `POST /api/v1/ai/parts-assistant/chat`
Headers:
- `Authorization: Bearer <jwt>` (chuyển tiếp per-request tới `parts-service`, không lưu trữ)
- `X-User-Id: <uuid>` *(tự động gắn bởi API Gateway để cô lập bộ nhớ hội thoại ngay cả khi refresh JWT)*

Request body (`extra="forbid"`):
```json
{
  "message": "Kiểm tra tồn kho lọc gió ở kho A",
  "conversation_id": "optional-session-id-max-128-chars"
}
```
- `message`: bắt buộc, 1–2000 ký tự (strip rồi kiểm tra không rỗng).
- `conversation_id`: tùy chọn, tối đa 128 ký tự in được; bỏ trống hệ thống tự sinh UUID.

Response (`200 OK`):
```json
{
  "conversation_id": "550e8400-e29b-41d4-a716-446655440000",
  "answer": "Hiện kho A có 10 cái lọc gió điều hòa (PT-000001)...",
  "status": "ok"
}
```
Các giá trị `status`:
- `ok`: đã trả lời qua LLM + tool đọc.
- `placeholder`: bật feature flag nhưng chưa cấu hình `OPENAI_API_KEY` / `OPENAI_MODEL`.
- `llm_timeout` / `llm_rate_limited` / `llm_unavailable` / `llm_error`: lỗi tạm thời phía LLM (không lưu lượt lỗi vào bộ nhớ).
- `max_tool_calls_reached`: vượt trần vòng lặp tool calling.

Mã lỗi HTTP:
- `503`: `PARTS_ASSISTANT_ENABLED=false`
- `429`: vượt `PARTS_ASSISTANT_RATE_LIMIT_PER_MINUTE`
- `422`: payload sai định dạng / rỗng / chứa field thừa

---

## 4. 7 Tool đọc được phép (Read-only `GET`)
| Tool | Endpoint `parts-service` | Ghi chú |
| :--- | :--- | :--- |
| `search_parts` | `GET /api/v1/parts` | Tìm danh mục theo từ khóa/trạng thái (`size <= 20`) |
| `get_part_by_id` | `GET /api/v1/parts/{id}` | Chi tiết theo UUID (đã lọc bỏ `unitCost`) |
| `get_part_by_code` | `GET /api/v1/parts/code/{partNumber}` | Chi tiết theo mã SKU (đã lọc bỏ `unitCost`) |
| `check_inventory` | `GET /api/v1/parts/inventory` | Tra tồn kho theo trạng thái/vị trí/từ khóa |
| `list_low_stock_parts` | `GET /api/v1/parts/inventory/low-stock` | Cảnh báo phụ tùng chạm mức tồn tối thiểu |
| `list_substitutes_by_id` | `GET /api/v1/parts/{partId}/substitutes` | Mã thay thế theo UUID (đã lọc bỏ `notes`) |
| `get_substitutes` | `GET /api/v1/parts/code/{partNumber}/substitutes` | Mã thay thế theo mã SKU (đã lọc bỏ `notes`) |

---

## 5. Quyết định bảo mật & Kiểm thử
- **Không lưu JWT:** `access_token` chỉ truyền per-request; khóa cô lập memory & rate limiter dùng SHA-256 của `X-User-Id` hoặc token.
- **Giả định xác thực:** `api-gateway` và `parts-service` chịu trách nhiệm xác minh chữ ký JWT và RBAC; `ai-service` giữ nguyên lỗi `401`/`403`/`404`/`5xx`/timeout (`data=None`, không bao giờ biến thành danh sách rỗng).
- **Lọc dữ liệu:** luôn bỏ `unitCost` và `notes` trước khi đưa cho LLM; audit log chỉ ghi `owner` (hash rút gọn), `conversation_id`, `tool`, `status`, `duration_ms` — không ghi JWT, API key, nội dung tin nhắn hay giá vốn.

### Chạy kiểm thử trên Windows / VS Code
```powershell
cd ai-service
.\.venv312\Scripts\python.exe -m compileall -q app/parts_assistant tests
.\.venv312\Scripts\python.exe -m pytest tests/ -v
.\.venv312\Scripts\python.exe -m pip check
```

### Chạy local
```powershell
cd ai-service
$env:PARTS_ASSISTANT_ENABLED="true"
$env:PARTS_SERVICE_URL="http://localhost:8085"
$env:OPENAI_API_KEY="sk-..."
$env:OPENAI_MODEL="gpt-4o-mini"
.\.venv312\Scripts\uvicorn.exe app.main:app --reload --reload-dir app --host 0.0.0.0 --port 8000
```
