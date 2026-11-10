# Sales Frontend Work Log

## 2026-11-10 — Lead Pipeline Page

- Added `LeadPipelinePage` under the Sales page ownership area and matched its typography, spacing, panels, and color system to the existing Sales Dashboard.
- Connected `/staff/sales/leads` to the new page while leaving the staff router master and Service/Parts routes untouched.
- Added six synthetic records in `features/sales/mocks/leads-demo.ts`, clearly marked as demo data and kept separate from the shared `Lead` DTO.
- The initial view shows the full list; selecting a row opens its detail panel, and the close control returns to the list-only view.
- Added client-side search, status chips, and a functional `Bộ lọc` menu for statuses such as `Mới` and `Đang tư vấn`; removed the unrelated temperature selector and duplicate disabled filter button.
- Added a React Hook Form create modal validated with the existing shared `leadSchema`. Submissions add a Lead to page state for the current session only; phone, scheduling, email, and update actions remain disabled because no Sales Lead API contract or MSW handler exists.
- Added demo-only profile and interaction history fields in the Sales feature type; the shared `@mekong/types` package was not changed.
- Validation: staff-portal lint and build passed. Browser checks confirmed list-only initial state, detail open/close, filtering from the menu, required-field validation, successful session-local Lead creation, loaded default vehicle image, and mobile layout without page-level horizontal overflow.

## Follow-up Needed

- Backend must confirm Lead list/create/update endpoints, request/response DTOs, pagination, status values, interaction history, and permissions before replacing the demo fixture or enabling mutations.
