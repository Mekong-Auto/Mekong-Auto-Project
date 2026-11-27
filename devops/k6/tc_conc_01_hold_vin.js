/**
 * ============================================================================
 * MEKONG AUTO 3S (ĐỀ TÀI 16) - KỊCH BẢN KIỂM THỬ ĐỒNG THỜI K6 (EVD_02)
 * Mã kịch bản : TC_CONC_01 - Chống giữ/bán trùng số khung VIN khi giao dịch đồng thời
 * Phụ trách   : Mai Xuân Hiển (SV10 - QA Automation & DevOps)
 * ============================================================================
 * MỤC TIÊU NGHIỆM THU (CHẠY THẬT TRÊN SALES-SERVICE:8082):
 *   Giả lập đúng 20 luồng Tư vấn bán hàng (20 Virtual Users) đồng loạt bấm nút
 *   "Giữ xe cho khách" (POST /api/v1/sales/vin-reservations) trên cùng chiếc xe
 *   màu Đỏ Ánh Kim trong kho (VIN = RKLBB0BE7P0046258, Corolla Altis 1.8V CVT):
 *     - BẮT BUỘC đúng 01 request thành công (HTTP 201 Created - PENDING_DEPOSIT)
 *     - BẮT BUỘC đúng 19 request còn lại bị chặn Race Condition (HTTP 409 Conflict - VIN_ALREADY_RESERVED)
 *     - TUYỆT ĐỐI 0 lỗi hệ thống (HTTP 500 / Timeout)
 *     - Bước teardown() tự động hủy lệnh giữ tạm sau khi đo xong để chạy lặp lại vô hạn lần!
 *
 * CÁCH CHẠY LẤY ẢNH MINH CHỨNG EVD_02 BẰNG 1 LỆNH DOCKER (không cần cài k6 vào máy):
 *   docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_01_hold_vin.js
 *
 * Hoặc nếu đã cài sẵn k6 trực tiếp trên Windows:
 *   k6 run -e SALES_BASE_URL=http://localhost:8082 devops/k6/tc_conc_01_hold_vin.js
 * ============================================================================
 */

import http from 'k6/http';
import { check, fail } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const holdSuccess2xx = new Counter('hold_success_2xx');
const holdConflict409 = new Counter('hold_conflict_409');
const holdUnexpectedError = new Counter('hold_unexpected_error');
const holdLatencyMs = new Trend('hold_latency_ms', true);

const BASE_URL = (__ENV.SALES_BASE_URL || 'http://host.docker.internal:8082').replace(/\/$/, '');
const TARGET_VIN = __ENV.TARGET_VIN || 'RKLBB0BE7P0046258'; // Corolla Altis 1.8V CVT (Đỏ Ánh Kim) - IN_WAREHOUSE, PDI PASSED
const TARGET_VARIANT_ID = Number(__ENV.TARGET_VARIANT_ID || 6);
const TARGET_MODEL_ID = Number(__ENV.TARGET_MODEL_ID || 2);
const HOLD_PATH = '/api/v1/sales/vin-reservations';
const TOTAL_VUS = Number(__ENV.VUS || 20);

// Staging RS256 Bearer JWT của CAR_SALES_STAFF (khớp JWKS trên mockoon-oem:3001/api/v1/oem/jwks.json)
const DEFAULT_STAGING_TOKEN =
  'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6Im1la29uZy1zdGFnaW5nLXJzMjU2LTIwMjYifQ.' +
  'eyJpc3MiOiJodHRwOi8vbW9ja29vbi1vZW06MzAwMSIsInN1YiI6IjExMTExMTExLTExMTEtNDExMS04MTExLTExMTExMTExMTEwNCIsImF1ZCI6WyJtZWtvbmctc2FsZXMiXSwiaWF0IjoxNzY3MjI1NjAwLCJleHAiOjE4NjE5MjAwMDAsInJvbGVzIjpbIkNBUl9TQUxFU19TVEFGRiJdfQ.' +
  'Hz3q7MHPLWO6cDCw89HID0DvAUKlFpdqvTFocGi9PWaeyIzL5Nn8UHa9QKuxb_Eum-0HwO96l6O9lGWxMNezwyHJ4X37gQTwowCSmhf3ZNEAAdwTFgWPeL_ZFWXAdRPLwgiY9OsfcJNAccQgCLX5a3U7hmN2pvJPlUr7mutcQC8hscV3RM5g2-nx0KhlL3Yr5z3XaHgn1JdleC_LILEH9KBzvsuz0HLMsWTLWozAsNTh7pI_McUJyp3jSYcwCus23WIv2ZNlw-gEno29oFbWpeM2V6ChsfC8VE0wplpqQ-UnDyQxqG8UEPEp84Kg71B2egcdJtinKL6uZVaRKsAsRQ';

const AUTH_HEADER = __ENV.AUTH_HEADER || `Bearer ${__ENV.AUTH_TOKEN || DEFAULT_STAGING_TOKEN}`;

function jsonHeaders() {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: AUTH_HEADER,
  };
}

function releaseActiveHoldIfAny() {
  const listRes = http.get(
    `${BASE_URL}${HOLD_PATH}?vin=${TARGET_VIN}&status=PENDING_DEPOSIT&pageSize=10`,
    { headers: jsonHeaders(), timeout: '10s' }
  );
  if (listRes.status === 200) {
    const rows = (listRes.json() && listRes.json().data) || [];
    for (const row of rows) {
      http.post(
        `${BASE_URL}${HOLD_PATH}/${row.id}/cancel`,
        JSON.stringify({ reason: 'Don dep giu cho tam truoc/sau kiem thu dong thoi k6 TC_CONC_01' }),
        { headers: jsonHeaders(), timeout: '10s' }
      );
    }
  }
}

export const options = {
  setupTimeout: '60s',
  scenarios: {
    concurrent_hold_vin: {
      executor: 'per-vu-iterations',
      vus: TOTAL_VUS,
      iterations: 1,
      maxDuration: '30s',
    },
  },
  thresholds: {
    hold_success_2xx: ['count==1'],
    hold_conflict_409: [`count==${TOTAL_VUS - 1}`],
    hold_unexpected_error: ['count==0'],
    http_req_duration: ['p(95)<2000'],
  },
};

export function setup() {
  releaseActiveHoldIfAny();

  const randomPhone = '09' + String(Math.floor(10000000 + Math.random() * 89999999));
  const custRes = http.post(
    `${BASE_URL}/api/v1/sales/customers`,
    JSON.stringify({
      fullName: 'Khach Hang Kiem Thu Dong Thoi K6',
      phone: randomPhone,
      email: `k6.${randomPhone}@mekongauto.vn`,
      preferredContactMethod: 'PHONE',
      consentMarketing: true,
    }),
    { headers: jsonHeaders(), timeout: '10s' }
  );
  if (custRes.status !== 201) {
    fail(`Khong tao duoc Customer trong setup(): HTTP ${custRes.status} - ${custRes.body}`);
  }
  const customerId = custRes.json().data.id;

  const items = [];
  for (let i = 0; i < TOTAL_VUS; i++) {
    const leadRes = http.post(
      `${BASE_URL}/api/v1/sales/leads`,
      JSON.stringify({
        customerId,
        interestedModelId: TARGET_MODEL_ID,
        source: 'SHOWROOM',
        budgetMin: 750000000,
        budgetMax: 850000000,
        priority: 'HIGH',
      }),
      { headers: jsonHeaders(), timeout: '10s' }
    );
    if (leadRes.status !== 201) {
      fail(`Khong tao duoc Lead #${i + 1}: HTTP ${leadRes.status} - ${leadRes.body}`);
    }
    const leadId = leadRes.json().data.id;

    const quotRes = http.post(
      `${BASE_URL}/api/v1/sales/quotations`,
      JSON.stringify({
        leadId,
        variantId: TARGET_VARIANT_ID,
        basePrice: 780000000,
        discountAmount: 0,
        registrationFeeEstimated: 78000000,
        insuranceEstimated: 0,
        accessoriesAmount: 0,
        validUntil: '2028-12-31T23:59:59Z',
      }),
      { headers: jsonHeaders(), timeout: '10s' }
    );
    if (quotRes.status !== 201) {
      fail(`Khong tao duoc Quotation #${i + 1}: HTTP ${quotRes.status} - ${quotRes.body}`);
    }
    const quotationId = quotRes.json().data.id;

    const subRes = http.post(
      `${BASE_URL}/api/v1/sales/quotations/${quotationId}/submit`,
      JSON.stringify({}),
      { headers: jsonHeaders(), timeout: '10s' }
    );
    if (subRes.status !== 200) {
      fail(`Khong submit duoc Quotation #${i + 1}: HTTP ${subRes.status} - ${subRes.body}`);
    }

    items.push({ leadId, quotationId });
  }

  return { items };
}

export default function (data) {
  const item = data.items[__VU - 1];
  const payload = JSON.stringify({
    leadId: item.leadId,
    quotationId: item.quotationId,
    vin: TARGET_VIN,
    holdType: 'STOCK_HOLD',
  });

  const res = http.post(`${BASE_URL}${HOLD_PATH}`, payload, {
    headers: jsonHeaders(),
    timeout: '10s',
  });

  holdLatencyMs.add(res.timings.duration);

  if (res.status === 200 || res.status === 201) {
    holdSuccess2xx.add(1);
  } else if (res.status === 409) {
    holdConflict409.add(1);
  } else {
    holdUnexpectedError.add(1);
  }

  check(res, {
    'Phan hoi nam trong tap hop le (201 Created hoac 409 VIN_ALREADY_RESERVED)': (r) =>
      r.status === 200 || r.status === 201 || r.status === 409,
    'Khong phat sinh loi may chu noi bo (HTTP 500)': (r) => r.status < 500 && r.status !== 0,
  });
}

export function teardown() {
  releaseActiveHoldIfAny();
}

export function handleSummary(data) {
  const okCount = data.metrics.hold_success_2xx ? data.metrics.hold_success_2xx.values.count : 0;
  const conflictCount = data.metrics.hold_conflict_409 ? data.metrics.hold_conflict_409.values.count : 0;
  const errCount = data.metrics.hold_unexpected_error ? data.metrics.hold_unexpected_error.values.count : 0;
  const p95 = data.metrics.hold_latency_ms
    ? data.metrics.hold_latency_ms.values['p(95)'].toFixed(2)
    : 'N/A';

  const passed = okCount === 1 && conflictCount === TOTAL_VUS - 1 && errCount === 0;

  const banner = [
    '',
    '======================================================================',
    '  MEKONG AUTO 3S - KẾT QUẢ KIỂM THỬ ĐỒNG THỜI K6 (MINH CHỨNG EVD_02)',
    '======================================================================',
    `  Mã kịch bản          : TC_CONC_01 (Advisory/Row Lock trên mekong_sales)`,
    `  Endpoint kiểm thử    : POST ${BASE_URL}${HOLD_PATH}`,
    `  Mã VIN tranh chấp    : ${TARGET_VIN} (Corolla Altis 1.8V Đỏ Ánh Kim)`,
    `  Tổng số luồng đồng thời (VUs)       : ${TOTAL_VUS}`,
    `  [1] Số lệnh Giữ xe THÀNH CÔNG (201) : ${okCount}   (Kỳ vọng: đúng 1)`,
    `  [2] Số lệnh Bị chặn trùng (409)     : ${conflictCount}  (Kỳ vọng: đúng ${TOTAL_VUS - 1})`,
    `  [3] Lỗi bất thường (5xx / Timeout)  : ${errCount}   (Kỳ vọng: 0)`,
    `  Thời gian phản hồi giữ VIN p(95)    : ${p95} ms`,
    '----------------------------------------------------------------------',
    `  KẾT LUẬN NGHIỆM THU  : ${passed ? 'ĐẠT 100% (PASS - CHỐNG RACE CONDITION THÀNH CÔNG)' : 'CHƯA ĐẠT (KIỂM TRA LẠI API / DỮ LIỆU SEED VIN)'}`,
    '======================================================================',
    '',
  ].join('\n');

  return {
    stdout: banner,
    'qa-reports/evd_02_k6_summary.json': JSON.stringify(
      {
        testCase: 'TC_CONC_01',
        evidenceCode: 'EVD_02',
        targetUrl: `${BASE_URL}${HOLD_PATH}`,
        targetVin: TARGET_VIN,
        totalConcurrentUsers: TOTAL_VUS,
        success2xxCount: okCount,
        conflict409Count: conflictCount,
        unexpectedErrorCount: errCount,
        p95HoldLatencyMs: Number(p95) || 0,
        passed,
        executedAt: new Date().toISOString(),
      },
      null,
      2
    ),
  };
}
