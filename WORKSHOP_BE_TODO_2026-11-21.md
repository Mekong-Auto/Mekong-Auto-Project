# Workshop — việc cần làm cho Customer Portal (phân loại theo bên phụ trách)

Ngày tạo: 2026-11-21  
Đối tượng: team workshop BE, FE Customer Portal, và các bên liên quan  
Bối cảnh: FE Customer Portal (phần workshop) đã kiểm tra với Docker thật, nối các field mới của workshop-service/parts-service. Tài liệu này phân rõ:

- **[BE]** — workshop/parts backend tự làm, không cần chờ ai.
- **[BE + FE]** — phải thống nhất contract/hành vi trước khi làm.
- **[CHỜ BÊN KHÁC]** — chưa hoàn thành vì module/bên khác chưa xong; ghi rõ ai đang chặn.

> Lưu ý: source BE `workshop-service` hiện **không có chỉnh sửa nào từ phía FE**. Container Docker đang chạy được build từ một image đã patch tạm; xem mục 1.

## 0. Tóm tắt trạng thái

| Nhóm | Số việc | Ghi chú |
|---|---|---|
| [BE] blocker + seed + migration | 4 nhóm | Phải xong trước khi demo end-to-end |
| [BE + FE] cần thống nhất | 8 mục | Có đề xuất, cần chốt |
| [CHỜ BÊN KHÁC] | 6 mục | Chủ yếu identity/sales/finance/vehicle/staff |
| Kết nối API & hiển thị dữ liệu workshop | ~95% | Đã chạy thật |
| Demo trọn kịch bản (approve, CSAT mới…) | ~85% | Vướng dữ liệu seed |

---

## 1. [BE] Blocker — workshop-service không boot từ source hiện tại

- `JobCardController` có **2 constructor**:
  - `(JobCardService, JobCardResponseMapper, JobTaskService)`
  - `(JobCardService, JobCardResponseMapper)` — constructor cũ còn sót.
- Spring không chọn được constructor → `BeanInstantiationException` / `No default constructor found` → crash-loop.
- Container `mekong-workshop-service` đang chạy vì image build từ bản đã xoá constructor cũ; **rebuild từ source hiện tại sẽ không lên**.
- Cách sửa: xoá constructor 2 tham số (hoặc `@Autowired` constructor 3 tham số và bỏ constructor cũ).

- [ ] Xoá constructor cũ, build lại image, xác nhận service boot.

## 2. [BE] Migration 011 / database-init

- `011_workshop_p2_features.sql` đã dùng `ADD COLUMN IF NOT EXISTS ... DEFAULT`; chạy được trên DB hiện tại **sau khi bổ sung default thủ công** cho volume cũ (các cột `id`, `active`, `estimated_cost`, `recommended_items`, `created_at` của `maintenance_packages` từng do Hibernate `ddl-auto=update` tạo).
- Chưa xác nhận trên volume sạch.
- Backup trước khi sửa: `devops/docker/.db-backup/backup-20261121.sql`.

- [ ] `docker compose down -v && docker compose up -d` trên volume sạch: `database-init` + migration 011 + `workshop_seed.sql` chạy hết, không cần can thiệp tay.
- [ ] Không dựa vào `ddl-auto=update` để bù migration.

## 3. [BE] Dữ liệu seed/demo chưa nhất quán

### 3.1. Nhiều quotation `current = true` trên cùng job card

- `JC-DEMO-VIOS-001` trả 2 quotation đều `current: true`; các `JC-QUOTATION-DEMO-*` cũng vậy.
- FE hiện ưu tiên `JobCardResponse.currentQuotationId` nên chưa hiển thị sai, nhưng dữ liệu không hợp lệ.

- [ ] Mỗi job card chỉ một quotation `current` (partial unique index hoặc cập nhật khi generate/approve/reject).
- [ ] Seed lại đúng một quotation hiện tại cho mỗi job card.

### 3.2. Trạng thái quotation bị test làm lệch

| VIN | Quotation | Trạng thái hiện tại |
|---|---|---|
| `RL4BZ3CDX00000004` | `51000001-1000-4000-8000-000000000001` | APPROVED |
| `RL4BZ3CDX00000005` | `51000001-1000-4000-8000-000000000002` | APPROVED |
| `RL4BZ3CDX00000006` | `51000002-1000-4000-8000-000000000001` | APPROVED |
| `RL4BZ3CDX00000007` | `51000002-1000-4000-8000-000000000002` | SENT_TO_CUSTOMER |

- Không còn VIN nào demo sạch “Chờ duyệt → Duyệt thành công”.
- VIN 7 approve trả `409` vì parts seed có reservation version cũ đã xuất kho một phần (`OIL-5W40`), quotation hiện tại là version 4 — BE chặn thay thế là đúng nghiệp vụ, seed sai.
- Hoàn nguyên SQL bị chặn ở phía công cụ FE; đề xuất reset DB theo seed.

- [ ] Reset DB bằng seed hoặc thêm VIN demo riêng cho luồng approve.
- [ ] Reservation parts của VIN demo approve phải cùng `quotationVersion` với quotation hiện tại.

### 3.3. Hồ sơ xe thiếu dữ liệu

- VIN `...0001`–`...0003` có `delivered_at = NULL`, `model_code = NULL` (seed tay); `generate_series` chỉ seed từ VIN 4 → UI hiện “Chưa cập nhật”.

- [ ] Seed `delivered_at`, `model_code` đồng nhất cho toàn bộ VIN demo.

### 3.4. Task seed còn tiếng Anh

- `Brake system diagnosis`, `Road test`… hiển thị nguyên văn cho khách. `technicianName`/`bayNumber` đã OK.

- [ ] Seed tên task tiếng Việt cho dữ liệu demo customer.

### 3.5. CSAT test còn tồn tại

- `JC-DEMO-HILUX-001` đã có CSAT (`rating 5`, “Test CSAT tu dong”, 2026-11-16). Mỗi job card chỉ một CSAT → form gửi mới không hiển thị cho VIN 3.

- [ ] Xoá CSAT test hoặc thêm job card `COMPLETED` khác chưa đánh giá.

## 4. [BE + FE] Cần thống nhất trước khi làm

**Mức ưu tiên:** Gấp (trước demo) = **4.6**; sớm (nên chốt trong tuần) = **4.1, 4.3**; trước khi chạy thật = **4.2, 4.8**; để sau = **4.4, 4.5, 4.7**. Không mục nào chặn việc sửa seed/migration ở mục 2–3.

| # | Vấn đề | Hiện trạng | Đề xuất | Ai quyết |
|---|---|---|---|---|
| 4.1 | Công thức `nextServiceKm` | BE trả `currentMileage + 5000` (12.000 → 17.000) | Làm tròn lên mốc 5.000 hoặc theo gói bảo dưỡng; chốt contract | BE + FE |
| 4.2 | Timezone `appointmentDate` | FE gửi local không offset; BE hiểu là giờ VN | Giữ nguyên và ghi rõ contract, hoặc chuyển sang ISO +07:00 | BE + FE |
| 4.3 | Thông điệp lỗi | Nhiều message tiếng Anh (`Parts service is unavailable`, `Only DRAFT...`), FE hiển thị nguyên văn | BE trả message tiếng Việt hoặc trả `code` để FE map | BE + FE |
| 4.4 | CSAT tiêu chí | CSAT chỉ có `rating` + `comment`; FE đã bỏ phần điểm theo tiêu chí | Nếu muốn giữ tiêu chí: thêm bảng/field + API, FE làm lại form | BE + FE |
| 4.5 | Đánh giá công khai | Chưa có API reviews cho khách; khối thống kê vẫn demo | Chọn: API tổng hợp ẩn danh, hoặc chỉ hiện CSAT của chính khách, hoặc giữ demo | BE + FE |
| 4.6 | PDF sổ bảo hành | FE có nút tải nhưng chưa có API | BE render PDF, hoặc FE dùng print-to-PDF và ẩn nút | BE + FE |
| 4.7 | Realtime tiến độ | WS `/ws/service-progress` chưa có consumer | Chốt message schema + khi nào bật; nếu chưa cần thì bỏ khỏi scope demo | BE + FE |
| 4.8 | Sức chứa khung giờ đặt lịch | Chưa kiểm tra double-booking | Bổ sung ở `AppointmentService` nếu cần; chốt rule (theo khoang/kỹ thuật viên/slot) | BE + FE |

## 5. [CHỜ BÊN KHÁC] Chưa hoàn thành vì bên khác chưa xong

| # | Hạng mục | Bên đang chặn | Ảnh hưởng tới Customer Portal | Tạm xử lý hiện tại |
|---|---|---|---|---|
| 5.1 | **Tài khoản khách hàng thật** (đăng ký/đăng nhập, `customerId`, quyền sở hữu xe) | `identity-service` mới chỉ có `IdentityServiceApplication` (skeleton) — chưa có API | Không có khách thật → chưa thể làm trang đăng ký; mọi dữ liệu gắn với customer demo `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa` | FE dùng auth demo localStorage; workshop Basic Auth `customer:password`; **chưa làm trang đăng ký** |
| 5.2 | **Hồ sơ khách hàng / đơn hàng / lái thử** | `sales-service` mới chỉ có `SalesServiceApplication` (skeleton) — chưa có dữ liệu khách, đơn hàng | Màn lái thử vẫn mock (`createTestDrive` TODO sales); không có luồng “khách mua xe → gán VIN” | FE mock lái thử; xe demo lấy từ seed workshop |
| 5.3 | **Danh mục xe/phiên bản/giá** | `vehicle-service` mới có entity/repository, chưa có API | FE customer đang dùng catalog tĩnh trong `data/catalog.ts` | Giữ catalog tĩnh |
| 5.4 | **Hoá đơn & thanh toán** | `finance-service` mới chỉ có `FinanceServiceApplication` (skeleton) | FE chưa có màn hoá đơn/thanh toán; job card `PAYMENT_PENDING` không thể hoàn tất trọn luồng | Ẩn khỏi scope; workshop có `InvoiceDTO` nhưng chưa có controller customer |
| 5.5 | **Đánh giá tổng hợp / review công khai** | Trước đây dự kiến thuộc `finance-service` (`/api/v1/finance/customer-reviews`), hiện chưa có | Khối “Đánh giá gần đây” và điểm trung bình vẫn demo | Giữ demo, ghi rõ “Dữ liệu demo” trên UI |
| 5.6 | **Dữ liệu OEM thật (triệu hồi)** | Hệ thống OEM chưa nối; đang dùng `mockoon-oem` (:3001) | Recall công khai chạy được nhưng dữ liệu OEM là mock; campaign nội bộ vẫn thật | BE đã hợp nhất OEM mock + `recall_campaigns` nội bộ |
| 5.7 | **Dữ liệu vận hành xưởng thật** (advisor tạo job card, cập nhật trạng thái, QC…) | Tài khoản nhân sự thật thuộc `identity-service` (chưa có); workshop đang dùng in-memory `advisor:password`. Staff Portal chưa được kiểm chứng trong phạm vi đợt này | Muốn job card “chạy” theo thao tác thật thay vì seed tĩnh thì cần nhân sự thật + Staff Portal hoàn thiện | Demo dùng dữ liệu seed |

> Ghi chú: `parts-service` **không còn là bên chặn** — đã có Dockerfile, container healthy, reserve/release chạy thật.

## 6. [BE] API có thể bổ sung (sau khi chốt với FE)

- [ ] Endpoint reviews công khai (nếu chọn hướng 4.5).
- [ ] Endpoint invoice cho customer (nếu Finance chưa làm, workshop có thể tạm trả `InvoiceDTO` từ quotation/job card).
- [ ] Quyết định màn warranty claim: dùng `warranty-claims` hiện có hay chờ module khác.
- [ ] Cho biết FE nên dùng `GET /maintenance-reminders/mine` thay cho `nextServiceKm` hay không.
- [ ] Kiểm tra sức chứa khung giờ đặt lịch (4.8).

## 7. Field FE đang phụ thuộc (không phá contract)

- `JobCardResponse`: `advisorPhone`, `currentQuotationId`, `bayNumber`, `technicianNames`, `statusHistory[].changedAt` (có offset), `cancelledReason`, `intakeOdometer`, `initialSymptoms`.
- Task (`GET /job-cards/{id}/tasks`): `taskName`, `status`, `standardLaborHours`, `technicianName`, `bayNumber`.
- Quotation: `status`, `totalLaborCost`, `totalPartsCost`, `taxAmount`, `grandTotal`, `customerApprovedAt`, `customerRejectedAt`, `current`, `quotationVersion`, `updatedAt`.
- Vehicle profile: `vin`, `brand`, `model`, `variant`, `licensePlate`, `productionYear`, `color`, `currentMileage`, `warrantyEndDate`, `warrantyKmLimit`, `deliveredAt`, `modelCode`, `nextServiceKm`.
- Service history: `jobCardId`, `jobCardNumber`, `completedAt`, `totalAmount`, `services`, `intakeOdometer`, `serviceType`, `dealerName`.
- Recall public: `recallFound`, `campaigns[].campaignId/campaignName/requiredPartCode/laborHours/issuedAt`; chỉ triệu hồi, không hồ sơ chủ xe.
- Appointment: `appointmentCode`, `licensePlate`, `note`, `appointmentDate`, `status`.
- CSAT: `POST /job-cards/{id}/csat` body `{ rating: 1..5, comment }`; `GET` trả survey hoặc 404.

Đã xác nhận chạy đúng: timestamp `+07:00`; customer không approve/reject `DRAFT` (409); parts reserve all-or-nothing + release bù khi lưu quotation lỗi.

## 8. Trạng thái môi trường/dữ liệu sau đợt test

- DB hiện tại là volume cũ đã bổ sung default thủ công; backup `devops/docker/.db-backup/backup-20261121.sql`.
- Dữ liệu bị test thay đổi: 3 quotation APPROVED (VIN 4/5/6), reservation parts tạo khi approve, 1 CSAT test cho job Hilux.
- Image `mekong-workshop-service` đang chạy được build từ bản patch constructor; source đã trả về nguyên bản.
- `mekong-parts-service` healthy tại `:8085`, catalog có `PT-000001`; workshop gọi qua `PARTS_SERVICE_URL=http://parts-service:8085`.

## 9. Checklist nghiệm thu (chia theo bên)

### 9.1. [BE] tự làm

- [ ] Fix constructor `JobCardController`; `docker compose up -d --build` không crash.
- [ ] Volume sạch: migration 011 + seed chạy hết.
- [ ] Mỗi job card đúng một quotation `current`.
- [ ] VIN demo duyệt báo giá thành công với parts-service (reservation version khớp).
- [ ] Seed đủ `delivered_at`, `model_code`; task tiếng Việt; CSAT demo trống.
- [ ] Trả lời/chốt các mục 4.1–4.8 trước khi FE làm tiếp.

### 9.2. [CHỜ BÊN KHÁC] — chỉ nghiệm thu khi các bên xong

- [ ] `identity-service` có API đăng ký/đăng nhập + customerId thật → FE mới làm trang đăng ký và bỏ auth demo.
- [ ] `sales-service` có dữ liệu khách/đơn hàng/lái thử → thay mock lái thử và gắn khách với VIN thật.
- [ ] `vehicle-service` có API danh mục xe → FE bỏ catalog tĩnh.
- [ ] `finance-service` có invoice/payment → mở luồng thanh toán và hoàn tất `PAYMENT_PENDING`.
- [ ] OEM thật thay mockoon → recall dùng dữ liệu thật.
- [ ] Staff Portal hoàn thiện → job card chạy theo thao tác thật thay vì seed.

### 9.3. [BE + FE] kiểm thử chung

- [ ] 4 luồng customer: theo dõi, bảo hành, tra cứu recall-only, đặt lịch.
- [ ] Approve/reject báo giá; CSAT gửi mới và đọc lại.
- [ ] Staff/Admin Portal vẫn build và không bị ảnh hưởng bởi field/thời gian mới.
