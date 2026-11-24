/**
 * ============================================================================
 * MEKONG AUTO 3S (ĐỀ TÀI 16) - KỊCH BẢN KIỂM THỬ ĐỒNG THỜI K6 (EVD_02)
 * Mã kịch bản : TC_CONC_01 - Chống giữ/bán trùng số khung VIN khi giao dịch đồng thời
 * Phụ trách   : Mai Xuân Hiển (SV10 - QA Automation & DevOps)
 * ============================================================================
 * MỤC TIÊU NGHIỆM THU:
 *   Giả lập đúng 20 Tư vấn bán hàng (20 Virtual Users - CAR_SALES_STAFF_01..20)
 *   cùng bấm nút "Giữ xe cho khách" trên chiếc xe đỏ cuối cùng trong bãi
 *   (VIN_RED_LAST = RL4BZ3CDX99900101) tại cùng một thời điểm:
 *     - BẮT BUỘC đúng 01 request thành công (HTTP 200 OK hoặc 201 Created)
 *     - BẮT BUỘC đúng 19 request còn lại bị chặn Race Condition (HTTP 409 Conflict)
 *     - TUYỆT ĐỐI 0 lỗi hệ thống (HTTP 500 / Timeout)
 *
 * CÁCH CHẠY LẤY ẢNH MINH CHỨNG EVD_02 BẰNG 1 LỆNH DOCKER (không cần cài k6 vào máy):
 *   docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_01_hold_vin.js
 *
 * Hoặc nếu đã cài sẵn k6 trực tiếp trên Windows:
 *   k6 run -e VEHICLE_BASE_URL=http://localhost:8083 devops/k6/tc_conc_01_hold_vin.js
 * ============================================================================
 */

import http from 'k6/http';
import { check } from 'k6';
import { Counter, Trend } from 'k6/metrics';

// Bộ đếm chuyên biệt để k6 tự chấm PASS/FAIL cho tiêu chí nghiệm thu EVD_02
const holdSuccess2xx = new Counter('hold_success_2xx');
const holdConflict409 = new Counter('hold_conflict_409');
const holdUnexpectedError = new Counter('hold_unexpected_error');
const holdLatencyMs = new Trend('hold_latency_ms', true);

// Tham số cấu hình linh hoạt qua biến môi trường (tự khớp khi vehicle-service lên cổng 8083)
const BASE_URL = (__ENV.VEHICLE_BASE_URL || 'http://host.docker.internal:8083').replace(/\/$/, '');
const TARGET_VIN = __ENV.TARGET_VIN || 'RL4BZ3CDX99900101'; // VIN_RED_LAST chuẩn 17 ký tự
const INCOMING_VIN = __ENV.INCOMING_VIN || 'RL4BZ3CDX99900102'; // VIN_RED_INCOMING gợi ý thay thế
const HOLD_PATH = __ENV.HOLD_PATH || `/api/v1/vehicles/${TARGET_VIN}/hold`;
const TOTAL_VUS = Number(__ENV.VUS || 20);
const AUTH_HEADER = __ENV.AUTH_HEADER || '';

export const options = {
  scenarios: {
    concurrent_hold_vin: {
      // 20 luồng ảo khởi chạy đồng loạt, mỗi tư vấn viên bấm giữ xe đúng 1 lần cùng thời điểm
      executor: 'per-vu-iterations',
      vus: TOTAL_VUS,
      iterations: 1,
      maxDuration: '30s',
    },
  },
  thresholds: {
    // Tiêu chí nghiệm thu cứng cho EVD_02: Đúng 1 người giữ được xe, 19 người nhận 409 Conflict
    hold_success_2xx: ['count==1'],
    hold_conflict_409: [`count==${TOTAL_VUS - 1}`],
    hold_unexpected_error: ['count==0'],
    http_req_duration: ['p(95)<2000'],
  },
};

export default function () {
  const staffIndex = String(__VU).padStart(2, '0');
  const staffId = `11111111-2222-4333-8444-5555555500${staffIndex}`;
  const staffCode = `CAR_SALES_STAFF_${staffIndex}`;

  const payload = JSON.stringify({
    vin: TARGET_VIN,
    staffId: staffId,
    staffCode: staffCode,
    holdMinutes: 30,
    fallbackIncomingVin: INCOMING_VIN,
    note: `[TC_CONC_01] ${staffCode} bấm giữ xe đồng thời cho khách`,
  });

  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Staff-Id': staffId,
    'X-Staff-Role': 'CAR_SALES_STAFF',
  };
  if (AUTH_HEADER) {
    headers.Authorization = AUTH_HEADER;
  }

  const res = http.post(`${BASE_URL}${HOLD_PATH}`, payload, {
    headers,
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
    'Phản hồi nằm trong tập hợp lệ (200/201 hoặc 409 Conflict)': (r) =>
      r.status === 200 || r.status === 201 || r.status === 409,
    'Không phát sinh lỗi máy chủ nội bộ (HTTP 500)': (r) => r.status < 500 && r.status !== 0,
  });
}

export function handleSummary(data) {
  const okCount = data.metrics.hold_success_2xx ? data.metrics.hold_success_2xx.values.count : 0;
  const conflictCount = data.metrics.hold_conflict_409 ? data.metrics.hold_conflict_409.values.count : 0;
  const errCount = data.metrics.hold_unexpected_error ? data.metrics.hold_unexpected_error.values.count : 0;
  const p95 = data.metrics.http_req_duration
    ? data.metrics.http_req_duration.values['p(95)'].toFixed(2)
    : 'N/A';

  const passed = okCount === 1 && conflictCount === TOTAL_VUS - 1 && errCount === 0;

  const banner = [
    '',
    '======================================================================',
    '  MEKONG AUTO 3S - KẾT QUẢ KIỂM THỬ ĐỒNG THỜI K6 (MINH CHỨNG EVD_02)',
    '======================================================================',
    `  Mã kịch bản          : TC_CONC_01 (Pessimistic Lock / SELECT FOR UPDATE)`,
    `  Endpoint kiểm thử    : POST ${BASE_URL}${HOLD_PATH}`,
    `  Mã VIN tranh chấp    : ${TARGET_VIN} (VIN_RED_LAST)`,
    `  Tổng số luồng đồng thời (VUs)       : ${TOTAL_VUS}`,
    `  [1] Số lệnh Giữ xe THÀNH CÔNG (2xx) : ${okCount}   (Kỳ vọng: đúng 1)`,
    `  [2] Số lệnh Bị chặn trùng (409)     : ${conflictCount}  (Kỳ vọng: đúng ${TOTAL_VUS - 1})`,
    `  [3] Lỗi bất thường (5xx / Timeout)  : ${errCount}   (Kỳ vọng: 0)`,
    `  Thời gian phản hồi p(95)            : ${p95} ms`,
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
        p95DurationMs: Number(p95) || 0,
        passed,
        executedAt: new Date().toISOString(),
      },
      null,
      2
    ),
  };
}
