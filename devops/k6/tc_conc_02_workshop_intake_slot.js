/**
 * ============================================================================
 * MEKONG AUTO 3S (ĐỀ TÀI 16) - KỊCH BẢN KIỂM THỬ ĐỒNG THỜI K6 (EVD_02)
 * Mã kịch bản : TC_CONC_02 - Khóa công suất khung giờ xưởng (lockActiveBays)
 *               và Chống trùng lặp tiếp nhận Job Card từ Lịch hẹn (Idempotency)
 * Phụ trách   : Mai Xuân Hiển (SV10 - QA Automation & DevOps)
 * ============================================================================
 * MỤC TIÊU NGHIỆM THU (CHẠY THẬT QUA API GATEWAY :8080 -> WORKSHOP-SERVICE :8084):
 *   Dùng RS256 JWT thật của tài khoản service.advisor (identity-service:8081):
 *   - Kịch bản 1 (slot_capacity_lock - 30 VUs đồng thời):
 *       30 luồng cùng đặt lịch hẹn vào ĐÚNG 1 khung giờ tương lai (2028-06-15 09:00).
 *       Xưởng có 25 khoang hoạt động (service_bays WHERE is_active = true).
 *       -> BẮT BUỘC đúng 25 request đặt thành công (HTTP 200 OK)
 *       -> BẮT BUỘC đúng 05 request vượt công suất bị chặn (HTTP 409 Conflict - SLOT_FULL)
 *       -> TUYỆT ĐỐI 0 lỗi 5xx / Deadlock
 *   - Kịch bản 2 (idempotent_intake_lock - 20 VUs đồng thời):
 *       20 luồng đồng loạt bấm "Tiếp nhận xe từ lịch hẹn" trên cùng 1 appointmentId
 *       (POST /api/v1/services/job-cards/from-appointment/{appointmentId}).
 *       -> BẮT BUỘC đúng 01 request tạo mới thành công (HTTP 201 Created)
 *       -> BẮT BUỘC đúng 19 request còn lại trả về cùng Job Card cũ (HTTP 200 OK - Idempotent)
 *       -> TUYỆT ĐỐI 0 lỗi 5xx / nhân đôi Job Card trong DB
 *   - Bước teardown() tự động hủy toàn bộ lịch hẹn & Job Card test và đăng xuất token!
 *
 * CÁCH CHẠY BẰNG DOCKER:
 *   docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_02_workshop_intake_slot.js
 * ============================================================================
 */

import http from 'k6/http';
import { check, fail } from 'k6';
import exec from 'k6/execution';
import { Counter, Trend } from 'k6/metrics';

const slotBooked2xx = new Counter('slot_booked_2xx');
const slotFull409 = new Counter('slot_full_409');
const slotUnexpectedError = new Counter('slot_unexpected_error');
const slotLatencyMs = new Trend('slot_latency_ms', true);

const intakeCreated201 = new Counter('intake_created_201');
const intakeReplayed200 = new Counter('intake_replayed_200');
const intakeUnexpectedError = new Counter('intake_unexpected_error');
const intakeLatencyMs = new Trend('intake_latency_ms', true);

const BASE_URL = (__ENV.WORKSHOP_BASE_URL || __ENV.GATEWAY_BASE_URL || 'http://host.docker.internal:8080').replace(/\/$/, '');
const AUTH_BASE_URL = (__ENV.AUTH_BASE_URL || 'http://host.docker.internal:8080').replace(/\/$/, '');
const ADVISOR_IDENTIFIER = __ENV.ADVISOR_IDENTIFIER || 'service.advisor';
const ADVISOR_PASSWORD = __ENV.ADVISOR_PASSWORD || 'MekongAuto@2026';

const TARGET_VIN = __ENV.TARGET_VIN || 'RL4BZ3CDX00000049';
const TARGET_CUSTOMER_ID = __ENV.TARGET_CUSTOMER_ID || '11111111-1111-4111-8111-111111111201';
const TARGET_FOREMAN_ID = __ENV.TARGET_FOREMAN_ID || '11111111-1111-4111-8111-111111111107';

function slotVinForVu(vu) {
  return `RL4BZ3CDX000000${String(10 + vu).padStart(2, '0')}`;
}

function computeFreshIntakeSlot() {
  const base = new Date('2028-07-03T00:00:00Z');
  const offsetDays = Math.floor(Math.random() * 140);
  base.setUTCDate(base.getUTCDate() + offsetDays);
  if (base.getUTCDay() === 0) {
    base.setUTCDate(base.getUTCDate() + 1); // tránh Chủ nhật xưởng nghỉ
  }
  const y = base.getUTCFullYear();
  const m = String(base.getUTCMonth() + 1).padStart(2, '0');
  const d = String(base.getUTCDate()).padStart(2, '0');
  const morningHours = ['08', '09', '10'];
  const hour = morningHours[Math.floor(Math.random() * morningHours.length)];
  return `${y}-${m}-${d}T${hour}:30:00`;
}

const SLOT_RACE_TIME = __ENV.SLOT_RACE_TIME || '2028-06-15T09:00:00';
const INTAKE_SLOT_TIME = __ENV.INTAKE_SLOT_TIME || computeFreshIntakeSlot();
const EXPECTED_BAYS = Number(__ENV.EXPECTED_BAYS || 25);
const SLOT_VUS = Number(__ENV.SLOT_VUS || 30);
const INTAKE_VUS = Number(__ENV.INTAKE_VUS || 20);
const RUN_TAG = `K6-CONC02-${Date.now()}`;

function authHeaders(token) {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

function loginAdvisor() {
  const res = http.post(
    `${AUTH_BASE_URL}/api/v1/auth/internal/login`,
    JSON.stringify({ identifier: ADVISOR_IDENTIFIER, password: ADVISOR_PASSWORD }),
    { headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, timeout: '10s' }
  );
  if (res.status !== 200) {
    fail(`Khong dang nhap duoc service.advisor (${AUTH_BASE_URL}): HTTP ${res.status} - ${res.body}`);
  }
  const token = res.json() && res.json().data && res.json().data.accessToken;
  if (!token) {
    fail(`Thieu accessToken khi dang nhap service.advisor: ${res.body}`);
  }
  return token;
}

function cleanupSlotAppointments(token, slotPrefix) {
  const listRes = http.get(`${BASE_URL}/api/v1/services/appointments`, {
    headers: authHeaders(token),
    timeout: '10s',
  });
  if (listRes.status !== 200) return;
  const rows = listRes.json() || [];
  for (const row of rows) {
    const dt = String(row.appointmentDate || '');
    if (
      (row.status === 'PENDING' || row.status === 'BOOKED' || row.status === 'CONFIRMED' || row.status === 'RESCHEDULED' || row.status === 'ARRIVED') &&
      dt.startsWith(slotPrefix)
    ) {
      http.patch(
        `${BASE_URL}/api/v1/services/appointments/${row.id}/cancel`,
        JSON.stringify({ reason: 'k6_TC_CONC_02_cleanup' }),
        { headers: authHeaders(token), timeout: '10s' }
      );
    }
  }
}

export const options = {
  setupTimeout: '60s',
  teardownTimeout: '60s',
  scenarios: {
    slot_capacity_lock: {
      executor: 'per-vu-iterations',
      vus: SLOT_VUS,
      iterations: 1,
      startTime: '0s',
      maxDuration: '30s',
      exec: 'testSlotCapacityLock',
    },
    idempotent_intake_lock: {
      executor: 'per-vu-iterations',
      vus: INTAKE_VUS,
      iterations: 1,
      startTime: '4s',
      maxDuration: '30s',
      exec: 'testIdempotentIntake',
    },
  },
  thresholds: {
    slot_booked_2xx: [`count==${EXPECTED_BAYS}`],
    slot_full_409: [`count==${SLOT_VUS - EXPECTED_BAYS}`],
    slot_unexpected_error: ['count==0'],
    intake_created_201: ['count==1'],
    intake_replayed_200: [`count==${INTAKE_VUS - 1}`],
    intake_unexpected_error: ['count==0'],
    http_req_duration: ['p(95)<2000'],
  },
};

function cancelOpenJobCardsForVin(token, vin) {
  const jcRes = http.get(`${BASE_URL}/api/v1/services/job-cards?vin=${vin}`, {
    headers: authHeaders(token),
    timeout: '10s',
  });
  if (jcRes.status !== 200) return;
  const rows = jcRes.json() || [];
  for (const jc of rows) {
    if (jc.status !== 'COMPLETED' && jc.status !== 'CANCELLED') {
      http.patch(
        `${BASE_URL}/api/v1/services/job-cards/${jc.id}/cancel?reason=k6_TC_CONC_02_preclean`,
        null,
        { headers: authHeaders(token), timeout: '10s' }
      );
    }
  }
}

export function setup() {
  const token = loginAdvisor();

  // Xác minh số khoang dịch vụ hoạt động thực tế khớp với kỳ vọng
  const baysRes = http.get(`${BASE_URL}/api/v1/services/service-bays`, {
    headers: authHeaders(token),
    timeout: '10s',
  });
  if (baysRes.status !== 200) {
    fail(`Khong doc duoc /api/v1/services/service-bays: HTTP ${baysRes.status} - ${baysRes.body}`);
  }
  const activeCount = (baysRes.json() || []).filter((b) => b.active === true).length;
  if (activeCount !== EXPECTED_BAYS) {
    fail(`So khoang active thuc te (${activeCount}) khac EXPECTED_BAYS (${EXPECTED_BAYS}). Chay lai voi -e EXPECTED_BAYS=${activeCount}`);
  }

  // Dọn sẵn 2 khung giờ thử nghiệm và Job Card cũ (nếu có) trên TARGET_VIN
  cancelOpenJobCardsForVin(token, TARGET_VIN);
  cleanupSlotAppointments(token, SLOT_RACE_TIME.slice(0, 16));
  cleanupSlotAppointments(token, INTAKE_SLOT_TIME.slice(0, 16));

  // Tạo sẵn 01 lịch hẹn BOOKED để 20 VUs tranh chấp tiếp nhận ở Kịch bản 2
  const aptRes = http.post(
    `${BASE_URL}/api/v1/services/appointments`,
    JSON.stringify({
      vin: TARGET_VIN,
      customerId: TARGET_CUSTOMER_ID,
      appointmentDate: INTAKE_SLOT_TIME,
      serviceType: 'PERIODIC_MAINTENANCE',
      mileageMilestone: 20000,
      note: `${RUN_TAG} intake appointment`,
    }),
    { headers: authHeaders(token), timeout: '10s' }
  );
  if (aptRes.status !== 200 && aptRes.status !== 201) {
    fail(`Khong tao duoc lich hen mau trong setup(): HTTP ${aptRes.status} - ${aptRes.body}`);
  }
  const intakeAppointmentId = aptRes.json().id;
  if (!intakeAppointmentId) {
    fail(`Phan hoi tao lich hen thieu truong id: ${aptRes.body}`);
  }

  // Đánh dấu ARRIVED theo quy trình xưởng mới trước khi tiếp nhận tạo Job Card
  const arrivedRes = http.patch(
    `${BASE_URL}/api/v1/services/appointments/${intakeAppointmentId}/arrived`,
    null,
    { headers: authHeaders(token), timeout: '10s' }
  );
  if (arrivedRes.status !== 200) {
    fail(`Khong danh dau ARRIVED duoc cho lich hen mau: HTTP ${arrivedRes.status} - ${arrivedRes.body}`);
  }

  return { token, intakeAppointmentId, runTag: RUN_TAG };
}

export function testSlotCapacityLock(data) {
  const vuIdx = exec.scenario.iterationInTest + 1;
  const payload = JSON.stringify({
    vin: slotVinForVu(vuIdx),
    customerId: TARGET_CUSTOMER_ID,
    appointmentDate: SLOT_RACE_TIME,
    serviceType: 'PERIODIC_MAINTENANCE',
    mileageMilestone: 20000,
    note: `${data.runTag} slot race VU=${vuIdx}`,
  });

  const res = http.post(`${BASE_URL}/api/v1/services/appointments`, payload, {
    headers: authHeaders(data.token),
    timeout: '10s',
  });

  slotLatencyMs.add(res.timings.duration);

  if (res.status === 200 || res.status === 201) {
    slotBooked2xx.add(1);
  } else if (res.status === 409) {
    slotFull409.add(1);
  } else {
    slotUnexpectedError.add(1);
  }

  check(res, {
    'Slot lock: tra ve 200 OK hoac 409 SLOT_FULL': (r) =>
      r.status === 200 || r.status === 201 || r.status === 409,
    'Slot lock: khong co loi 5xx': (r) => r.status < 500 && r.status !== 0,
  });
}

export function testIdempotentIntake(data) {
  const payload = JSON.stringify({
    foremanId: TARGET_FOREMAN_ID,
    intakeOdometer: 25500,
    fuelLevel: 'HALF',
    initialSymptoms: `${data.runTag} idempotent intake test`,
  });

  const res = http.post(
    `${BASE_URL}/api/v1/services/job-cards/from-appointment/${data.intakeAppointmentId}`,
    payload,
    { headers: authHeaders(data.token), timeout: '10s' }
  );

  intakeLatencyMs.add(res.timings.duration);

  if (res.status === 201) {
    intakeCreated201.add(1);
  } else if (res.status === 200) {
    intakeReplayed200.add(1);
  } else {
    intakeUnexpectedError.add(1);
  }

  check(res, {
    'Intake lock: tra ve 201 Created hoac 200 OK idempotent': (r) =>
      r.status === 201 || r.status === 200,
    'Intake lock: body chua jobCard id hop le': (r) => {
      try {
        return Boolean(r.json() && r.json().id && r.json().jobCardNumber);
      } catch (_) {
        return false;
      }
    },
    'Intake lock: khong co loi 5xx': (r) => r.status < 500 && r.status !== 0,
  });
}

export function teardown(data) {
  if (!data || !data.token) return;

  // 1. Dọn toàn bộ lịch hẹn tạo bởi Kịch bản 1
  cleanupSlotAppointments(data.token, SLOT_RACE_TIME.slice(0, 16));

  // 2. Xác minh CHỈ CÓ ĐÚNG 01 Job Card được tạo cho runTag này rồi hủy sạch
  const jcRes = http.get(`${BASE_URL}/api/v1/services/job-cards?vin=${TARGET_VIN}`, {
    headers: authHeaders(data.token),
    timeout: '10s',
  });
  if (jcRes.status === 200) {
    const matching = (jcRes.json() || []).filter((jc) =>
      String(jc.initialSymptoms || '').startsWith(data.runTag)
    );
    if (matching.length !== 1) {
      fail(`Phat hien nhan doi hoac thieu Job Card cho ${data.runTag}: tim thay ${matching.length} ban ghi (ky vong dung 1)!`);
    }
    for (const jc of matching) {
      http.patch(
        `${BASE_URL}/api/v1/services/job-cards/${jc.id}/cancel?reason=k6_TC_CONC_02_cleanup`,
        null,
        { headers: authHeaders(data.token), timeout: '10s' }
      );
    }
  }

  // 3. Thu hồi phiên đăng nhập test
  http.post(`${AUTH_BASE_URL}/api/v1/auth/internal/logout`, JSON.stringify({}), {
    headers: authHeaders(data.token),
    timeout: '10s',
  });
}

export function handleSummary(data) {
  const booked = data.metrics.slot_booked_2xx ? data.metrics.slot_booked_2xx.values.count : 0;
  const slot409 = data.metrics.slot_full_409 ? data.metrics.slot_full_409.values.count : 0;
  const slotErr = data.metrics.slot_unexpected_error ? data.metrics.slot_unexpected_error.values.count : 0;
  const slotP95 = data.metrics.slot_latency_ms ? data.metrics.slot_latency_ms.values['p(95)'].toFixed(2) : 'N/A';

  const jc201 = data.metrics.intake_created_201 ? data.metrics.intake_created_201.values.count : 0;
  const jc200 = data.metrics.intake_replayed_200 ? data.metrics.intake_replayed_200.values.count : 0;
  const jcErr = data.metrics.intake_unexpected_error ? data.metrics.intake_unexpected_error.values.count : 0;
  const jcP95 = data.metrics.intake_latency_ms ? data.metrics.intake_latency_ms.values['p(95)'].toFixed(2) : 'N/A';

  const passed =
    booked === EXPECTED_BAYS &&
    slot409 === SLOT_VUS - EXPECTED_BAYS &&
    slotErr === 0 &&
    jc201 === 1 &&
    jc200 === INTAKE_VUS - 1 &&
    jcErr === 0;

  const banner = [
    '',
    '======================================================================',
    '  MEKONG AUTO 3S - KẾT QUẢ KIỂM THỬ ĐỒNG THỜI K6 (MINH CHỨNG EVD_02)',
    '======================================================================',
    `  Mã kịch bản             : TC_CONC_02 (Workshop PR #76 Slot Lock + Idempotent Intake)`,
    `  Gateway / Service đích  : ${BASE_URL}`,
    '  --- [A] Khóa công suất khung giờ (lockActiveBays FOR UPDATE) ---',
    `  Tổng luồng đồng thời    : ${SLOT_VUS} VUs (Công suất xưởng: ${EXPECTED_BAYS} khoang)`,
    `  Đặt lịch thành công 200 : ${booked}   (Kỳ vọng: đúng ${EXPECTED_BAYS})`,
    `  Chặn vượt công suất 409 : ${slot409}    (Kỳ vọng: đúng ${SLOT_VUS - EXPECTED_BAYS})`,
    `  Lỗi bất thường          : ${slotErr}    (Kỳ vọng: 0) | p(95): ${slotP95} ms`,
    '  --- [B] Tiếp nhận Job Card từ Lịch hẹn (findByIdForUpdate) ---',
    `  Tổng luồng đồng thời    : ${INTAKE_VUS} VUs trên cùng 1 appointmentId`,
    `  Tạo mới Job Card (201)  : ${jc201}    (Kỳ vọng: đúng 1)`,
    `  Idempotent Replay (200) : ${jc200}   (Kỳ vọng: đúng ${INTAKE_VUS - 1})`,
    `  Lỗi bất thường          : ${jcErr}    (Kỳ vọng: 0) | p(95): ${jcP95} ms`,
    '----------------------------------------------------------------------',
    `  KẾT LUẬN NGHIỆM THU     : ${passed ? 'ĐẠT 100% (PASS - KHÓA KHOANG & IDEMPOTENCY AN TOÀN TUYỆT ĐỐI)' : 'CHƯA ĐẠT (KIỂM TRA LOG WORKSHOP-SERVICE)'}`,
    '======================================================================',
    '',
  ].join('\n');

  return { stdout: banner };
}
