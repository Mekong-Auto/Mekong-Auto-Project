# Sales contract review and signing flow

## Workflow

Contract review/signing is stored separately from `contract_status`, which remains the payment/cancellation state:

1. Sale creates a `DRAFT` and submits it for review.
2. `SALES_MANAGER` reviews it in Admin Portal → Quản lý Kinh doanh.
3. The manager approves it or requests changes with a note.
4. After approval, Sale prints the available summary, obtains signatures outside the system, uploads the signed scan, and sends it to the manager queue.
5. The manager downloads and checks the scan, then verifies it or requests a replacement with a note.
6. Verification records `signed_at`, marks the uploaded document verified, and updates the linked Lead according to the existing contract-signing rules.

Every transition is appended to `sales_contract_workflow_events`. Previous signed-document versions are retained with their verification outcome.

## Database

Apply `Data Mekong-Auto/postgresql/migrations/029_sales_contract_review_flow.sql` to the `mekong_sales` database before deploying this version. The Sales Service uses Hibernate `ddl-auto=validate`; it does not apply the migration itself.

New database installations using `Data Mekong-Auto/postgresql/03_sales.sql` receive the same workflow columns and tables.

## Private document storage

Document upload is off by default. Enable `SALES_CONTRACT_DOCUMENT_STORAGE_ENABLED=true` only after the private Sales MinIO bucket and credentials are available. It reuses the Sales MinIO endpoint, bucket, credentials, and timeout settings already documented in `LICENSE_IMAGE_UPLOAD.md`; the API does not expose MinIO URLs.

The Sales storage credential must be granted least-privilege access to `sales/contracts/*` in the already provisioned private bucket: `PutObject`, `GetObject`, and `DeleteObject`. The existing license-image policy only names `sales/license-images/*`, so expand it for this prefix. Do not make the bucket public or grant bucket-policy/admin permissions.

Only PDF, JPEG, and PNG content that matches its detected file signature is accepted, with a 10 MiB limit. Image dimensions are bounded. Downloads require Sales API authentication, use attachment disposition, `Cache-Control: no-store`, and `X-Content-Type-Options: nosniff`.

If storage is disabled or unavailable, upload/download return an explicit service error. Objects are not silently replaced or made public. If a database write fails after an upload, the service attempts to remove the unreferenced object and logs cleanup failure.

## Current scope

The workflow does not provide legal contract generation, dealer legal-entity configuration, e-signature/email delivery, or multi-installment plans. The existing print action is explicitly a data summary, not a legally approved contract template.
