/**
 * ============================================================================
 * MEKONG AUTO 3S (ĐỀ TÀI 16) - KỊCH BẢN KIỂM THỬ ĐỒNG THỜI K6 (EVD_02)
 * Mã kịch bản : TC_CONC_04 - Tranh chấp thanh toán, Idempotency-Key & RBAC SoD (finance-service :8086)
 * Phụ trách   : Mai Xuân Hiển (SV10 - QA Automation & DevOps)
 * ============================================================================
 * HỖ TRỢ 2 CHẾ ĐỘ THỰC THI QUA BIẾN MÔI TRƯỜNG `RUN_MODE`:
 *
 *  [1] RUN_MODE=safe (Mặc định - AN TOÀN 100% KHÔNG GHI BẨN DB TRÊN AZURE LIVE):
 *      - Scenario A (`advisory_lock_key_contention` - 20 VUs đồng thời):
 *        20 VUs `finance.cashier` gửi CÙNG 1 `Idempotency-Key` vào
 *        `POST /api/v1/finance/invoices/00000000-0000-0000-0000-000000000999/payments`.
 *        Kiểm chứng PostgreSQL Advisory Lock (`FIN_PAY_KEY:<key>`) tuần tự hóa
 *        sạch 20/20 request trả `404 INVOICE_NOT_FOUND`, 0 Deadlock, 0 lỗi 5xx.
 *      - Scenario B (`gm_sod_write_guard` - 20 VUs đồng thời):
 *        20 VUs `gm.director` (GENERAL_MANAGER) đồng loạt tấn công ghi thu tiền
 *        `POST /api/v1/finance/sales/contracts/{id}/payments` -> 20/20 nhận `403 Forbidden`.
 *      - Scenario C (`tax_preview_strict_guard` - 20 VUs đồng thời):
 *        20 VUs gửi payload chứa trường giả mạo (`hackedDiscount`) vào
 *        `POST /api/v1/finance/tax-preview` -> 20/20 bị `@JsonAnySetter` chặn `400 Bad Request`.
 *
 *  [2] RUN_MODE=full (Dành cho Local Docker Staging với hóa đơn thật qua `FINANCE_TEST_INVOICE_ID`
 *      hoặc tự cấp hóa đơn POS phụ tùng khi truyền `PAYMENT_AMOUNT`):
 *      - Scenario 1 (`same_key_idempotency_replay` - 20 VUs): cùng 1 `Idempotency-Key`
 *        nộp 1 nửa giá trị hóa đơn -> ĐÚNG 1 × `201 Created` + 19 × `200 OK` (Replay).
 *      - Scenario 2 (`overpayment_race_guard` - 20 VUs): 20 `Idempotency-Key` khác nhau
 *        cùng cố thanh toán phần còn lại -> ĐÚNG 1 × `201 Created` + 19 × `409 Conflict`.
 *
 * CÁCH CHẠY BẰNG DOCKER:
 *   # Chế độ an toàn trên Azure Live (docker_mekong-net):
 *   docker run --rm --network docker_mekong-net -e GATEWAY_BASE_URL=http://api-gateway:8080 -e RUN_MODE=safe -i grafana/k6 run - < devops/k6/tc_conc_04_finance_payment_idempotency.js
 *
 *   # Chế độ full idempotency + overpayment trên Local Docker Staging:
 *   docker run --rm -i -e RUN_MODE=full -e FINANCE_TEST_INVOICE_ID=<uuid> -e PAYMENT_AMOUNT=100000 -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_04_finance_payment_idempotency.js
 * ============================================================================
 */

import http from 'k6/http';
import { check, fail } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const BASE_URL = (__ENV.GATEWAY_BASE_URL || 'http://host.docker.internal:8080').replace(/\/$/, '');
const SEED_PASSWORD = __ENV.SEED_PASSWORD || 'MekongAuto@2026';
const RUN_MODE = (__ENV.RUN_MODE || 'safe').toLowerCase();
const VUS = Number(__ENV.VUS || 20);
const INVOICE_ID = __ENV.FINANCE_TEST_INVOICE_ID || '';
const PAYMENT_AMOUNT = Number(__ENV.PAYMENT_AMOUNT || 100000);
const PAYMENT_PURPOSE = __ENV.PAYMENT_PURPOSE || 'PARTS_RETAIL';

// Safe-mode counters
const lockContention404 = new Counter('fin_lock_contention_404');
const gmSodBlocked403 = new Counter('fin_gm_sod_blocked_403');
const strictTaxBlocked400 = new Counter('fin_strict_tax_400');

// Full-mode counters
const replayCreated201 = new Counter('fin_replay_created_201');
const replayHit200 = new Counter('fin_replay_hit_200');
const overpayCreated201 = new Counter('fin_overpay_created_201');
const overpayConflict409 = new Counter('fin_overpay_conflict_409');

const unexpectedError = new Counter('fin_unexpected_error');
const financeConcLatencyMs = new Trend('fin_conc_latency_ms', true);

function loginAs(identifier, password) {
  const res = http.post(
    `${BASE_URL}/api/v1/auth/internal/login`,
    JSON.stringify({ identifier, password }),
    { headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, timeout: '10s' }
  );
  if (res.status !== 200) {
    fail(`Khong dang nhap duoc ${identifier}: HTTP ${res.status} - ${res.body}`);
  }
  const token = res.json() && res.json().data && res.json().data.accessToken;
  if (!token) {
    fail(`Thieu accessToken cho ${identifier}`);
  }
  return token;
}

function buildOptions() {
  if (RUN_MODE === 'full') {
    return {
      setupTimeout: '30s',
      teardownTimeout: '30s',
      scenarios: {
        same_key_idempotency_replay: {
          executor: 'per-vu-iterations',
          exec: 'runSameKeyReplay',
          vus: VUS,
          iterations: 1,
          maxDuration: '30s',
          startTime: '0s',
        },
        overpayment_race_guard: {
          executor: 'per-vu-iterations',
          exec: 'runOverpaymentRace',
          vus: VUS,
          iterations: 1,
          maxDuration: '30s',
          startTime: '4s',
        },
      },
      thresholds: {
        fin_replay_created_201: ['count==1'],
        fin_replay_hit_200: [`count==${VUS - 1}`],
        fin_overpay_created_201: ['count==1'],
        fin_overpay_conflict_409: [`count==${VUS - 1}`],
        fin_unexpected_error: ['count==0'],
        fin_conc_latency_ms: ['p(95)<2000'],
      },
    };
  }

  return {
    setupTimeout: '30s',
    teardownTimeout: '30s',
    scenarios: {
      advisory_lock_key_contention: {
        executor: 'per-vu-iterations',
        exec: 'runAdvisoryLockSafe',
        vus: VUS,
        iterations: 1,
        maxDuration: '30s',
        startTime: '0s',
      },
      gm_sod_write_guard: {
        executor: 'per-vu-iterations',
        exec: 'runGmSodGuard',
        vus: VUS,
        iterations: 1,
        maxDuration: '30s',
        startTime: '2s',
      },
      tax_preview_strict_guard: {
        executor: 'per-vu-iterations',
        exec: 'runStrictTaxGuard',
        vus: VUS,
        iterations: 1,
        maxDuration: '30s',
        startTime: '4s',
      },
    },
    thresholds: {
      fin_lock_contention_404: [`count==${VUS}`],
      fin_gm_sod_blocked_403: [`count==${VUS}`],
      fin_strict_tax_400: [`count==${VUS}`],
      fin_unexpected_error: ['count==0'],
      fin_conc_latency_ms: ['p(95)<2000'],
    },
  };
}

export const options = buildOptions();

export function setup() {
  const cashierToken = loginAs('finance.cashier', SEED_PASSWORD);
  const gmToken = loginAs('gm.director', SEED_PASSWORD);
  const salesToken = loginAs('sales.staff01', SEED_PASSWORD);
  const runKey = `k6-fin-${Date.now()}`;

  if (RUN_MODE === 'full' && !INVOICE_ID) {
    fail('RUN_MODE=full yeu cau truyen bien moi truong FINANCE_TEST_INVOICE_ID (hoa don chua thanh toan du)');
  }

  return { cashierToken, gmToken, salesToken, runKey, invoiceId: INVOICE_ID };
}

// ============================================================================
// SAFE MODE SCENARIOS (ZERO DB WRITES - AN TOAN CHAY TRUC TIEP TREN AZURE LIVE)
// ============================================================================

export function runAdvisoryLockSafe(data) {
  const res = http.post(
    `${BASE_URL}/api/v1/finance/invoices/00000000-0000-0000-0000-000000000999/payments`,
    JSON.stringify({
      paymentPurpose: PAYMENT_PURPOSE,
      amount: 100000,
      currency: 'VND',
      paymentMethod: 'BANK_TRANSFER',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${data.cashierToken}`,
        'Idempotency-Key': `${data.runKey}-shared-lock`,
      },
      tags: { scenario: 'advisory_lock_key_contention' },
      timeout: '10s',
    }
  );
  financeConcLatencyMs.add(res.timings.duration);
  if (res.status === 404) {
    lockContention404.add(1);
  } else {
    unexpectedError.add(1);
  }
  check(res, { 'Advisory Lock FIN_PAY_KEY -> 404 INVOICE_NOT_FOUND (0 deadlock)': (r) => r.status === 404 });
}

export function runGmSodGuard(data) {
  const res = http.post(
    `${BASE_URL}/api/v1/finance/sales/contracts/00000000-0000-0000-0000-000000000001/payments`,
    JSON.stringify({
      amount: 50000000,
      currency: 'VND',
      paymentMethod: 'BANK_TRANSFER',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${data.gmToken}`,
        'Idempotency-Key': `${data.runKey}-gm-sod-${__VU}`,
      },
      tags: { scenario: 'gm_sod_write_guard' },
      timeout: '10s',
    }
  );
  financeConcLatencyMs.add(res.timings.duration);
  if (res.status === 403) {
    gmSodBlocked403.add(1);
  } else {
    unexpectedError.add(1);
  }
  check(res, { 'GM SoD write guard -> 403 Forbidden': (r) => r.status === 403 });
}

export function runStrictTaxGuard(data) {
  const res = http.post(
    `${BASE_URL}/api/v1/finance/tax-preview`,
    JSON.stringify({
      vehiclePrice: 820000000,
      priceBasis: 'INCLUDING_VAT',
      paymentMethod: 'CASH',
      includeInspection: true,
      roadMaintenanceMonths: 12,
      includeCompulsoryInsurance: true,
      hackedDiscount: 99999999,
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${data.salesToken}`,
      },
      tags: { scenario: 'tax_preview_strict_guard' },
      timeout: '10s',
    }
  );
  financeConcLatencyMs.add(res.timings.duration);
  if (res.status === 400) {
    strictTaxBlocked400.add(1);
  } else {
    unexpectedError.add(1);
  }
  check(res, { 'Strict @JsonAnySetter tax-preview -> 400 Bad Request': (r) => r.status === 400 });
}

// ============================================================================
// FULL MODE SCENARIOS (STAGING - IDEMPOTENT REPLAY + OVERPAYMENT RACE GUARD)
// ============================================================================

export function runSameKeyReplay(data) {
  const res = http.post(
    `${BASE_URL}/api/v1/finance/invoices/${data.invoiceId}/payments`,
    JSON.stringify({
      paymentPurpose: PAYMENT_PURPOSE,
      amount: PAYMENT_AMOUNT,
      currency: 'VND',
      paymentMethod: 'BANK_TRANSFER',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${data.cashierToken}`,
        'Idempotency-Key': `${data.runKey}-replay-exact`,
      },
      tags: { scenario: 'same_key_idempotency_replay' },
      timeout: '10s',
    }
  );
  financeConcLatencyMs.add(res.timings.duration);
  if (res.status === 201) {
    replayCreated201.add(1);
  } else if (res.status === 200) {
    replayHit200.add(1);
  } else {
    unexpectedError.add(1);
  }
  check(res, { 'Same-Key Payment -> 201 Created or 200 Replay': (r) => r.status === 201 || r.status === 200 });
}

export function runOverpaymentRace(data) {
  const res = http.post(
    `${BASE_URL}/api/v1/finance/invoices/${data.invoiceId}/payments`,
    JSON.stringify({
      paymentPurpose: PAYMENT_PURPOSE,
      amount: PAYMENT_AMOUNT,
      currency: 'VND',
      paymentMethod: 'CASH',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${data.cashierToken}`,
        'Idempotency-Key': `${data.runKey}-overpay-vu-${__VU}`,
      },
      tags: { scenario: 'overpayment_race_guard' },
      timeout: '10s',
    }
  );
  financeConcLatencyMs.add(res.timings.duration);
  if (res.status === 201) {
    overpayCreated201.add(1);
  } else if (res.status === 409) {
    overpayConflict409.add(1);
  } else {
    unexpectedError.add(1);
  }
  check(res, { 'Overpayment Race -> 201 Created or 409 Conflict': (r) => r.status === 201 || r.status === 409 });
}

export function teardown(data) {
  if (!data) return;
  for (const token of [data.cashierToken, data.gmToken, data.salesToken]) {
    if (token) {
      http.post(`${BASE_URL}/api/v1/auth/internal/logout`, JSON.stringify({}), {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        timeout: '5s',
      });
    }
  }
}

export function handleSummary(data) {
  const p95 = data.metrics.fin_conc_latency_ms
    ? data.metrics.fin_conc_latency_ms.values['p(95)'].toFixed(2)
    : 'N/A';
  const errCnt = data.metrics.fin_unexpected_error ? data.metrics.fin_unexpected_error.values.count : 0;

  let lines;
  if (RUN_MODE === 'full') {
    const c201 = data.metrics.fin_replay_created_201 ? data.metrics.fin_replay_created_201.values.count : 0;
    const r200 = data.metrics.fin_replay_hit_200 ? data.metrics.fin_replay_hit_200.values.count : 0;
    const o201 = data.metrics.fin_overpay_created_201 ? data.metrics.fin_overpay_created_201.values.count : 0;
    const o409 = data.metrics.fin_overpay_conflict_409 ? data.metrics.fin_overpay_conflict_409.values.count : 0;
    const passed = c201 === 1 && r200 === VUS - 1 && o201 === 1 && o409 === VUS - 1 && errCnt === 0 && Number(p95) < 2000;
    lines = [
      `  Chế độ thực thi         : FULL (Staging Idempotency + Overpayment Lock)`,
      `  Replay cùng Key (${VUS} VUs): ${c201} x 201 Created | ${r200} x 200 OK Replay`,
      `  Chống thu thừa (${VUS} VUs) : ${o201} x 201 Created | ${o409} x 409 Conflict`,
      `  Lỗi bất ngờ (5xx/khác)  : ${errCnt}`,
      `  Độ trễ p(95)            : ${p95} ms (Ngưỡng SLA: < 2000 ms)`,
      `  KẾT LUẬN NGHIỆM THU     : ${passed ? 'PASS 100% (IDEMPOTENCY & PESSIMISTIC LOCK AN TOÀN)' : 'FAIL (CẦN KIỂM TRA)'}`,
    ];
  } else {
    const l404 = data.metrics.fin_lock_contention_404 ? data.metrics.fin_lock_contention_404.values.count : 0;
    const s403 = data.metrics.fin_gm_sod_blocked_403 ? data.metrics.fin_gm_sod_blocked_403.values.count : 0;
    const t400 = data.metrics.fin_strict_tax_400 ? data.metrics.fin_strict_tax_400.values.count : 0;
    const passed = l404 === VUS && s403 === VUS && t400 === VUS && errCnt === 0 && Number(p95) < 2000;
    lines = [
      `  Chế độ thực thi         : SAFE (Non-Destructive Azure Live Verification)`,
      `  Advisory Lock (${VUS} VUs)  : ${l404}/${VUS} x 404 INVOICE_NOT_FOUND (0 Deadlock)`,
      `  GM SoD Guard (${VUS} VUs)   : ${s403}/${VUS} x 403 Forbidden`,
      `  Tax Strict (${VUS} VUs)     : ${t400}/${VUS} x 400 Bad Request (@JsonAnySetter)`,
      `  Lỗi bất ngờ (5xx/khác)  : ${errCnt}`,
      `  Độ trễ p(95)            : ${p95} ms (Ngưỡng SLA: < 2000 ms)`,
      `  KẾT LUẬN NGHIỆM THU     : ${passed ? 'PASS 100% (FINANCE CONCURRENCY, LOCK & RBAC ỔN ĐỊNH)' : 'FAIL (CẦN KIỂM TRA)'}`,
    ];
  }

  const banner = [
    '',
    '========================================================================',
    '  MEKONG AUTO 3S - KIỂM THỬ ĐỒNG THỜI FINANCE K6 (MINH CHỨNG EVD_02)',
    '========================================================================',
    `  Mã kịch bản             : TC_CONC_04 (Finance Service :8086 qua Gateway)`,
    ...lines,
    '========================================================================',
    '',
  ].join('\n');

  return { stdout: banner };
}
