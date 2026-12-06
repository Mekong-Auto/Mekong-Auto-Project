# Workshop Reception API

Migration: `Data Mekong-Auto/postgresql/migrations/022_workshop_reception.sql`

`Reception` is an intake record separate from `Appointment` and `JobCard`. Creating an appointment does not create a reception. Appointment check-in atomically marks the appointment `ARRIVED` and creates one reception; it does not create a Job Card or authorize repairs.

## Endpoints

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/services/receptions/appointments/lookup?appointmentCode=...` | Service Advisor, Foreman | Find by appointment code; alternatively use `phone` or `licensePlate` (exactly one filter). |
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
| POST | `/api/v1/services/receptions/{id}/received` | Service Advisor, Foreman | Finalize handover after required checklist, odometer, fuel, and customer acknowledgement are supplied. |
| POST | `/api/v1/services/receptions/{id}/cancel` | Service Advisor, Foreman | Cancel an open Reception with an auditable reason. |
| POST / GET | `/api/v1/services/receptions/{id}/intake-images` | Service Advisor, Foreman / customer owner may list | Upload or list up to 10 JPEG/PNG photos (5 MiB maximum per image). |

## State and authorization rules

- Reception starts in `CHECKING`, or `WAITING` when the current active-bay availability snapshot is full. Waiting does not reserve a bay; starting work rechecks capacity.
- Allowed status changes are `WAITING → CHECKING`, and `CHECKING|WAITING → RECEIVED|CANCELLED`. `ARRIVED` remains an Appointment state, not a Reception state.
- A `PENDING_CONFIRMATION` appointment can be checked in only with a note. Its transition to `ARRIVED`, the Reception insert, copied appointment items, and audit rows share a transaction.
- Appointment-linked Reception IDs are unique. Open receptions are also serialized by locking the vehicle row and guarded by a partial unique VIN index.
- Appointment items are copied as `PENDING_APPROVAL`; no check-in, diagnosis, quotation, or VAT action authorizes repairs. Only the authenticated vehicle-owning Customer can accept or reject a line. `repair_authorized` is true exactly when the line is `ACCEPTED`.
- `OUT_OF_SCOPE` items are created as `REJECTED`. Diagnosis states (`NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`) are independent of approval.
- To create a vehicle profile during walk-in, the customer ID must already be represented by an existing Workshop vehicle profile. This module has no customer registry or Identity lookup; integrating first-time customer lookup from Identity remains a separate dependency.
- `RECEIVED` requires an actual handover name, non-negative odometer, valid fuel level, a non-empty exterior checklist, and the staff member's acknowledgement that the customer signed/consented. If the customer does not sign or the handover is ineligible, cancel with the reason.
- Once received, the handover profile and photos are locked. Diagnostic updates and customer approvals remain separate operations.

## Local validation

Run the Workshop reactor tests from the repository root:

```powershell
mvn -f backend/pom.xml -pl workshop-service -am test
```
