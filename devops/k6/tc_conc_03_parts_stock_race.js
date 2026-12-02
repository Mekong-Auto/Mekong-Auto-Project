/**
 * ============================================================================
 * MEKONG AUTO 3S (ĐỀ TÀI 16) - KỊCH BẢN KIỂM THỬ ĐỒNG THỜI K6 (EVD_02)
 * Mã kịch bản : TC_CONC_03 - Chống bán âm tồn kho phụ tùng POS (Pessimistic Lock)
 * Phụ trách   : Mai Xuân Hiển (SV10 - QA Automation & DevOps)
 * ============================================================================
 * MỤC TIÊU NGHIỆM THU (CHẠY THẬT QUA API GATEWAY :8080 -> PARTS-SERVICE :8085):
 *   - Bước setup(): Đăng nhập parts.wh (RS256 JWT), tạo 01 mã phụ tùng tạm
 *     (K6-RACE-<ts>) và nhập kho ĐÚNG 01 đơn vị (quantity_on_hand = 1).
 *   - 25 Virtual Users (25 thu ngân POS) đồng loạt gọi POST /api/v1/parts/counter-sales
 *     với requestId riêng biệt để mua 01 đơn vị cuối cùng đó:
 *       + BẮT BUỘC đúng 01 request mua thành công (HTTP 201 Created)
 *       + BẮT BUỘC đúng 24 request bị chặn hết hàng (HTTP 409 Conflict)
 *       + TUYỆT ĐỐI 0 lỗi hệ thống (HTTP 5xx / Deadlock)
 *   - Bước teardown(): Truy vấn GET /api/v1/parts/{partId} xác nhận bất biến
 *     quantityOnHand === 0 && quantityAvailable === 0 (TUYỆT ĐỐI KHÔNG ÂM!),
 *     sau đó ngừng kinh doanh (DELETE soft-delete) mã phụ tùng tạm & đăng xuất token.
 *
 * CÁCH CHẠY BẰNG DOCKER:
 *   docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_03_parts_stock_race.js
 * ============================================================================
 */

import http from 'k6/http';
import { check, fail } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const posSuccess201 = new Counter('pos_success_201');
const posConflict409 = new Counter('pos_conflict_409');
const posUnexpectedError = new Counter('pos_unexpected_error');
const posLatencyMs = new Trend('pos_latency_ms', true);

const BASE_URL = (__ENV.PARTS_BASE_URL || __ENV.GATEWAY_BASE_URL || 'http://host.docker.internal:8080').replace(/\/$/, '');
const AUTH_BASE_URL = (__ENV.AUTH_BASE_URL || 'http://host.docker.internal:8080').replace(/\/$/, '');
const STAFF_IDENTIFIER = __ENV.PARTS_STAFF_IDENTIFIER || 'parts.wh';
const STAFF_PASSWORD = __ENV.PARTS_STAFF_PASSWORD || 'MekongAuto@2026';
const WAREHOUSE_STAFF_ID = __ENV.WAREHOUSE_STAFF_ID || '11111111-1111-4111-8111-111111111111';
const TOTAL_VUS = Number(__ENV.VUS || 25);
const UNIT_PRICE = 250000;

function authHeaders(token) {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

function loginPartsStaff() {
  const res = http.post(
    `${AUTH_BASE_URL}/api/v1/auth/internal/login`,
    JSON.stringify({ identifier: STAFF_IDENTIFIER, password: STAFF_PASSWORD }),
    { headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, timeout: '10s' }
  );
  if (res.status !== 200) {
    fail(`Khong dang nhap duoc parts.wh (${AUTH_BASE_URL}): HTTP ${res.status} - ${res.body}`);
  }
  const token = res.json() && res.json().data && res.json().data.accessToken;
  if (!token) {
    fail(`Thieu accessToken khi dang nhap parts.wh: ${res.body}`);
  }
  return token;
}

export const options = {
  setupTimeout: '60s',
  teardownTimeout: '30s',
  scenarios: {
    concurrent_pos_stock_race: {
      executor: 'per-vu-iterations',
      vus: TOTAL_VUS,
      iterations: 1,
      maxDuration: '30s',
    },
  },
  thresholds: {
    pos_success_201: ['count==1'],
    pos_conflict_409: [`count==${TOTAL_VUS - 1}`],
    pos_unexpected_error: ['count==0'],
    http_req_duration: ['p(95)<2000'],
  },
};

export function setup() {
  const token = loginPartsStaff();
  const ts = Date.now();
  const partNumber = `K6-RACE-${ts}`;

  // 1. Tạo mã phụ tùng tạm độc lập (tồn khởi tạo = 0)
  const createRes = http.post(
    `${BASE_URL}/api/v1/parts`,
    JSON.stringify({
      partNumber,
      partName: `Phụ tùng kiểm thử Race Condition k6 (${ts})`,
      unit: 'Cái',
      unitCost: 150000,
      retailPrice: UNIT_PRICE,
      warrantyMonths: 6,
      minSafetyStock: 1,
      warehouseLocation: 'KHO-K6-RACE',
      initialQuantity: 0,
    }),
    { headers: authHeaders(token), timeout: '10s' }
  );
  if (createRes.status !== 201) {
    fail(`Khong tao duoc phu tung tam trong setup(): HTTP ${createRes.status} - ${createRes.body}`);
  }
  const partId = createRes.json().data.partId;

  // 2. Nhập kho ĐÚNG 01 đơn vị duy nhất
  const inRes = http.post(
    `${BASE_URL}/api/v1/parts/${partId}/stock-in`,
    JSON.stringify({
      quantity: 1,
      unitCost: 150000,
      warehouseLocation: 'KHO-K6-RACE',
      referenceNumber: `K6-IN-${ts}`,
      notes: 'Nhập đúng 01 đơn vị kiểm thử tranh chấp tồn kho POS k6 TC_CONC_03',
      performedBy: WAREHOUSE_STAFF_ID,
    }),
    { headers: authHeaders(token), timeout: '10s' }
  );
  if (inRes.status !== 200) {
    fail(`Khong nhap kho duoc 1 don vi trong setup(): HTTP ${inRes.status} - ${inRes.body}`);
  }

  return { token, partId, partNumber, runId: String(ts) };
}

export default function (data) {
  const payload = JSON.stringify({
    requestId: `K6-POS-${data.runId}-VU${__VU}`,
    warehouseStaffId: WAREHOUSE_STAFF_ID,
    items: [
      {
        partId: data.partId,
        quantity: 1,
        expectedUnitPrice: UNIT_PRICE,
      },
    ],
  });

  const res = http.post(`${BASE_URL}/api/v1/parts/counter-sales`, payload, {
    headers: authHeaders(data.token),
    timeout: '10s',
  });

  posLatencyMs.add(res.timings.duration);

  if (res.status === 201) {
    posSuccess201.add(1);
  } else if (res.status === 409) {
    posConflict409.add(1);
  } else {
    posUnexpectedError.add(1);
  }

  check(res, {
    'POS Race: tra ve 201 Created hoac 409 Khong du ton kho': (r) =>
      r.status === 201 || r.status === 409,
    'POS Race: khong phat sinh loi 5xx': (r) => r.status < 500 && r.status !== 0,
  });
}

export function teardown(data) {
  if (!data || !data.token || !data.partId) return;

  // 1. Xác minh bất biến tồn kho sau cuộc đua: quantityOnHand PHẢI BẰNG 0 (không âm!)
  const detailRes = http.get(`${BASE_URL}/api/v1/parts/${data.partId}`, {
    headers: authHeaders(data.token),
    timeout: '10s',
  });
  if (detailRes.status !== 200) {
    fail(`Khong doc lai duoc ton kho trong teardown(): HTTP ${detailRes.status}`);
  }
  const detail = detailRes.json().data;
  if (detail.quantityOnHand !== 0 || detail.quantityAvailable !== 0) {
    fail(
      `VI PHAM BAT BIEN TON KHO! SKU ${data.partNumber}: quantityOnHand=${detail.quantityOnHand}, quantityAvailable=${detail.quantityAvailable} (ky vong ca hai bang 0)`
    );
  }

  // 2. Ngừng kinh doanh (soft-delete) mã phụ tùng thử nghiệm
  http.del(`${BASE_URL}/api/v1/parts/${data.partId}`, null, {
    headers: authHeaders(data.token),
    timeout: '10s',
  });

  // 3. Đăng xuất phiên test
  http.post(`${AUTH_BASE_URL}/api/v1/auth/internal/logout`, JSON.stringify({}), {
    headers: authHeaders(data.token),
    timeout: '10s',
  });
}

export function handleSummary(data) {
  const okCount = data.metrics.pos_success_201 ? data.metrics.pos_success_201.values.count : 0;
  const conflictCount = data.metrics.pos_conflict_409 ? data.metrics.pos_conflict_409.values.count : 0;
  const errCount = data.metrics.pos_unexpected_error ? data.metrics.pos_unexpected_error.values.count : 0;
  const p95 = data.metrics.pos_latency_ms ? data.metrics.pos_latency_ms.values['p(95)'].toFixed(2) : 'N/A';

  const passed = okCount === 1 && conflictCount === TOTAL_VUS - 1 && errCount === 0;

  const banner = [
    '',
    '======================================================================',
    '  MEKONG AUTO 3S - KẾT QUẢ KIỂM THỬ ĐỒNG THỜI K6 (MINH CHỨNG EVD_02)',
    '======================================================================',
    `  Mã kịch bản               : TC_CONC_03 (Pessimistic Lock POS trên mekong_parts)`,
    `  Endpoint kiểm thử         : POST ${BASE_URL}/api/v1/parts/counter-sales`,
    `  Tổng luồng đồng thời (VUs): ${TOTAL_VUS} (Tồn kho ban đầu: đúng 1 đơn vị)`,
    `  [1] Bán lẻ THÀNH CÔNG 201 : ${okCount}   (Kỳ vọng: đúng 1)`,
    `  [2] Chặn hết tồn kho 409  : ${conflictCount}  (Kỳ vọng: đúng ${TOTAL_VUS - 1})`,
    `  [3] Lỗi bất thường (5xx)  : ${errCount}   (Kỳ vọng: 0)`,
    `  [4] Tồn cuối (teardown)   : 0 (Đã xác minh không âm & ngừng kinh doanh SKU tạm)`,
    `  Thời gian phản hồi p(95)  : ${p95} ms`,
    '----------------------------------------------------------------------',
    `  KẾT LUẬN NGHIỆM THU       : ${passed ? 'ĐẠT 100% (PASS - CHỐNG BÁN ÂM TỒN KHO THÀNH CÔNG)' : 'CHƯA ĐẠT (KIỂM TRA LOG PARTS-SERVICE)'}`,
    '======================================================================',
    '',
  ].join('\n');

  return { stdout: banner };
}
