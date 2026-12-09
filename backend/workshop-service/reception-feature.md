# Workshop Reception API

Last updated: 2026-12-08

Migration nền: `Data Mekong-Auto/postgresql/migrations/022_workshop_reception.sql`; mở rộng `027_workshop_step3_enhancements.sql` cho phép MIME `image/webp` trên ảnh tiếp nhận và thêm dữ liệu đến sớm/trễ cho Appointment (chi tiết trong `appointment-feature.md`).

`Reception` is an intake record separate from `Appointment` and `JobCard`. Creating an appointment does not create a reception. Appointment check-in atomically marks the appointment `ARRIVED` and creates one reception; it does not create a Job Card or authorize repairs.

## Endpoints

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/services/receptions` | Service Advisor, Foreman | List and filter by `status`, `date`, or `vin`; paged response includes `data`, `totalElements`, and `meta.total`. |
| GET | `/api/v1/services/receptions/appointments/lookup?appointmentCode=...` | Service Advisor, Foreman | Find by appointment code; alternatively use exactly one of `phone`, `licensePlate`, or `vin`. `/appointments` is a compatible alias. |
| POST | `/api/v1/services/receptions/check-in` | Service Advisor, Foreman | Create Reception from `{ "appointmentId": "...", "note": "..." }`. Repeated calls return the existing Reception. |
| POST | `/api/v1/services/receptions/walk-ins` | Service Advisor, Foreman | Create a `WALK_IN` Reception without an Appointment. Supply an existing `customerId`, VIN, plate, and vehicle fields when the VIN is new. |
| GET | `/api/v1/services/receptions/mine` | Customer | List the authenticated customer's receptions. |
| GET | `/api/v1/services/receptions/{id}` | Customer owner, Service Advisor, Foreman | Read one Reception. Customer ownership is checked server-side. |
| GET | `/api/v1/services/receptions/{id}/history` | Customer owner, Service Advisor, Foreman | Read status-transition audit. |
| POST | `/api/v1/services/receptions/{id}/items` | Service Advisor, Foreman | Add a maintenance package, operation, repair, diagnostic, parts, or out-of-scope item. |
| PATCH | `/api/v1/services/receptions/{id}/items/{itemId}/diagnosis` | Service Advisor, Foreman | Update diagnostic status independently of repair approval. |
| PATCH | `/api/v1/services/receptions/{id}/items/{itemId}/approval` | Customer owner | Set an undecided item to `ACCEPTED` or `REJECTED`; rejection requires a reason. |
| POST | `/api/v1/services/receptions/{id}/items/{itemId}/cancel` | Service Advisor, Foreman | Cancel an item with a reason. |
| PATCH | `/api/v1/services/receptions/{id}/vehicle` | Service Advisor, Foreman | Correct vehicle plate/profile before receipt is finalized. VIN and owner cannot be changed here. |
| POST | `/api/v1/services/receptions/{id}/start-checking` | Service Advisor, Foreman | Move a waiting Reception to `CHECKING` when the capacity snapshot has an available bay. |
| POST | `/api/v1/services/receptions/{id}/waiting` | Service Advisor, Foreman | Move a Reception in `CHECKING` back to `WAITING`. |
| POST | `/api/v1/services/receptions/{id}/received` | Service Advisor, Foreman | Finalize handover after required checklist, odometer, fuel, and customer acknowledgement are supplied. |
| POST | `/api/v1/services/receptions/{id}/cancel` | Service Advisor, Foreman | Cancel an open Reception with an auditable reason. |
| POST / GET | `/api/v1/services/receptions/{id}/intake-images` | Service Advisor, Foreman / customer owner may list | Upload or list up to 10 JPEG/PNG/WebP photos (5 MiB maximum per image). Upload validates declared MIME type against file signature. |

## State and authorization rules

- Reception starts in `CHECKING`, or `WAITING` when the current active-bay availability snapshot is full. Waiting does not reserve a bay; starting work rechecks capacity.
- Allowed status changes include `WAITING → CHECKING`, `CHECKING → WAITING`, and `CHECKING|WAITING → RECEIVED|CANCELLED`. `ARRIVED` remains an Appointment state, not a Reception state.
- A `PENDING_CONFIRMATION` appointment can be checked in only with a note. Its transition to `ARRIVED`, the Reception insert, copied appointment items, and audit rows share a transaction.
- A new Reception can be created from an appointment after an earlier linked Reception is `CANCELLED`; open Reception uniqueness is enforced separately from historical cancelled records. Open receptions are serialized by locking the vehicle row and guarded by a partial unique VIN index.
- `RECEIVED` requires at least one non-cancelled request item. If the customer requested inspection only and no item exists, the workflow creates a `DIAGNOSTIC` item rather than receiving an empty work request.
- Appointment items are copied as `PENDING_APPROVAL`; no check-in, diagnosis, quotation, or VAT action authorizes repairs. Only the authenticated vehicle-owning Customer can accept or reject a line. `repair_authorized` is true exactly when the line is `ACCEPTED`.
- `OUT_OF_SCOPE` items are created as `REJECTED`. Diagnosis states (`NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`) are independent of approval.
- To create a vehicle profile during walk-in, the customer ID must already be represented by an existing Workshop vehicle profile. This module has no customer registry or Identity lookup; integrating first-time customer lookup from Identity remains a separate dependency.
- `RECEIVED` requires an actual handover name, non-negative odometer, valid fuel level, a non-empty exterior checklist, and the staff member's acknowledgement that the customer signed/consented. If the customer does not sign or the handover is ineligible, cancel with the reason.
- Once received, the handover profile and photos are locked. Diagnostic updates and customer approvals remain separate operations.

## Job Card handoff

`POST /api/v1/services/job-cards/from-reception/{receptionId}` creates a Job Card only from a `RECEIVED` Reception. It copies VIN/customer, odometer, fuel level, intake notes and request items into the Job Card/JobTask records, retaining each item's approval state. A partial unique index prevents more than one open Job Card per Reception or VIN; a duplicate open Job Card is returned as a conflict rather than silently duplicated. The existing `POST /api/v1/services/job-cards/from-appointment/{appointmentId}` flow remains available.

## Local validation

Run the Workshop reactor tests from the repository root:

```powershell
mvn -f backend/pom.xml -pl workshop-service -am test
```

On 2026-12-08, the Workshop Maven unit suite passed with **211 tests, 0 failures, 0 errors, 0 skipped**; `git diff --check` also passed. These are unit-level results. Migration `027` has not been replayed against PostgreSQL in this verification, and the new upload/transition endpoints have not been smoke-tested against the running service.
