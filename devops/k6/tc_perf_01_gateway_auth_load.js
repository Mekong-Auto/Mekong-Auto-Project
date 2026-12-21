/**
 * ============================================================================
 * MEKONG AUTO 3S (ĐỀ TÀI 16) - KỊCH BẢN KIỂM THỬ CHỊU TẢI K6 (EVD_02)
 * Mã kịch bản : TC_PERF_01 - Đo hiệu năng API Gateway + RS256 JWT + 6 Microservices
 * Phụ trách   : Mai Xuân Hiển (SV10 - QA Automation & DevOps)
 * ============================================================================
 * MỤC TIÊU NGHIỆM THU (50 VUs CHẠY THẬT QUA API GATEWAY :8080):
 *   Mỗi vòng lặp của 50 Virtual Users lần lượt đi qua API Gateway (:8080)
 *   với chữ ký RS256 JWT thật từ identity-service (:8081) tới đủ 6 dịch vụ sống
 *   (100% thao tác ĐỌC - hoàn toàn không phát sinh dữ liệu ghi rác):
 *     1. GET /api/v1/auth/me                                (Identity Service :8081)
 *     2. GET /api/v1/sales/leads?page=1&pageSize=10         (Sales Service    :8082)
 *     3. GET /api/v1/vehicles/catalog/models                (Vehicle Service  :8083)
 *     4. GET /api/v1/services/service-bays                  (Workshop Service :8084)
 *     5. GET /api/v1/parts?page=0&size=10                   (Parts Service    :8085)
 *     6. GET /api/v1/finance/reports/collections?from=...   (Finance Service  :8086)
 *   Ngưỡng nghiệm thu (SLA):
 *     - Tỷ lệ lỗi toàn hệ thống (http_req_failed) < 1% (kỳ vọng 0.00%)
 *     - Độ trễ p(95) toàn cục và từng dịch vụ < 500 ms
 *
 * CÁCH CHẠY BẰNG DOCKER:
 *   # Local Docker Staging:
 *   docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_perf_01_gateway_auth_load.js
 *
 *   # Trên mạng nội bộ Azure VM (docker_mekong-net, 100% read-only):
 *   docker run --rm --network docker_mekong-net -e GATEWAY_BASE_URL=http://api-gateway:8080 -e PEAK_VUS=50 -i grafana/k6 run - < devops/k6/tc_perf_01_gateway_auth_load.js
 * ============================================================================
 */

import http from 'k6/http';
import { check, fail, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const authMeDuration = new Trend('gateway_auth_me_ms', true);
const salesLeadsDuration = new Trend('gateway_sales_leads_ms', true);
const vehicleModelsDuration = new Trend('gateway_vehicle_models_ms', true);
const workshopBaysDuration = new Trend('gateway_workshop_bays_ms', true);
const partsListDuration = new Trend('gateway_parts_list_ms', true);
const financeReportDuration = new Trend('gateway_finance_report_ms', true);

const BASE_URL = (__ENV.GATEWAY_BASE_URL || 'http://host.docker.internal:8080').replace(/\/$/, '');
const PEAK_VUS = Number(__ENV.PEAK_VUS || 50);
const SEED_PASSWORD = __ENV.SEED_PASSWORD || 'MekongAuto@2026';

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

export const options = {
  setupTimeout: '30s',
  teardownTimeout: '30s',
  scenarios: {
    gateway_sustained_load: {
      executor: 'ramping-vus',
      startVUs: 10,
      stages: [
        { duration: '5s', target: PEAK_VUS },
        { duration: '15s', target: PEAK_VUS },
        { duration: '5s', target: 0 },
      ],
      gracefulRampDown: '5s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
    gateway_auth_me_ms: ['p(95)<500'],
    gateway_sales_leads_ms: ['p(95)<500'],
    gateway_vehicle_models_ms: ['p(95)<500'],
    gateway_workshop_bays_ms: ['p(95)<500'],
    gateway_parts_list_ms: ['p(95)<500'],
    gateway_finance_report_ms: ['p(95)<500'],
  },
};

export function setup() {
  const salesToken = loginAs('sales.staff01', SEED_PASSWORD);
  const advisorToken = loginAs('service.advisor', SEED_PASSWORD);
  const gmToken = loginAs('gm.director', SEED_PASSWORD);
  return { salesToken, advisorToken, gmToken };
}

export default function (data) {
  const salesHeaders = {
    Accept: 'application/json',
    Authorization: `Bearer ${data.salesToken}`,
  };
  const advisorHeaders = {
    Accept: 'application/json',
    Authorization: `Bearer ${data.advisorToken}`,
  };
  const gmHeaders = {
    Accept: 'application/json',
    Authorization: `Bearer ${data.gmToken}`,
  };

  // 1. Identity /me qua Gateway
  const rAuth = http.get(`${BASE_URL}/api/v1/auth/me`, {
    headers: salesHeaders,
    tags: { service: 'identity' },
    timeout: '5s',
  });
  authMeDuration.add(rAuth.timings.duration);
  check(rAuth, { 'Identity /auth/me -> 200': (r) => r.status === 200 });

  // 2. Sales Leads qua Gateway
  const rSales = http.get(`${BASE_URL}/api/v1/sales/leads?page=1&pageSize=10`, {
    headers: salesHeaders,
    tags: { service: 'sales' },
    timeout: '5s',
  });
  salesLeadsDuration.add(rSales.timings.duration);
  check(rSales, { 'Sales /sales/leads -> 200': (r) => r.status === 200 });

  // 3. Vehicle Catalog Models qua Gateway
  const rVehicle = http.get(`${BASE_URL}/api/v1/vehicles/catalog/models`, {
    headers: salesHeaders,
    tags: { service: 'vehicle' },
    timeout: '5s',
  });
  vehicleModelsDuration.add(rVehicle.timings.duration);
  check(rVehicle, { 'Vehicle /vehicles/catalog/models -> 200': (r) => r.status === 200 });

  // 4. Workshop Service Bays qua Gateway (RS256 JWT service.advisor)
  const rWorkshop = http.get(`${BASE_URL}/api/v1/services/service-bays`, {
    headers: advisorHeaders,
    tags: { service: 'workshop' },
    timeout: '5s',
  });
  workshopBaysDuration.add(rWorkshop.timings.duration);
  check(rWorkshop, { 'Workshop /services/service-bays -> 200': (r) => r.status === 200 });

  // 5. Parts Catalog qua Gateway
  const rParts = http.get(`${BASE_URL}/api/v1/parts?page=0&size=10`, {
    headers: salesHeaders,
    tags: { service: 'parts' },
    timeout: '5s',
  });
  partsListDuration.add(rParts.timings.duration);
  check(rParts, { 'Parts /parts -> 200': (r) => r.status === 200 });

  // 6. Finance Collections Report qua Gateway (RS256 JWT gm.director)
  const rFinance = http.get(
    `${BASE_URL}/api/v1/finance/reports/collections?from=2026-01-01T00:00:00Z&to=2026-12-31T23:59:59Z`,
    {
      headers: gmHeaders,
      tags: { service: 'finance' },
      timeout: '5s',
    }
  );
  financeReportDuration.add(rFinance.timings.duration);
  check(rFinance, { 'Finance /finance/reports/collections -> 200': (r) => r.status === 200 });

  sleep(0.1);
}

export function teardown(data) {
  if (!data) return;
  for (const token of [data.salesToken, data.advisorToken, data.gmToken]) {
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
  const totalReqs = data.metrics.http_reqs ? data.metrics.http_reqs.values.count : 0;
  const rps = data.metrics.http_reqs ? data.metrics.http_reqs.values.rate.toFixed(1) : 'N/A';
  const failRate = data.metrics.http_req_failed
    ? (data.metrics.http_req_failed.values.rate * 100).toFixed(2)
    : '0.00';
  const overallP95 = data.metrics.http_req_duration
    ? data.metrics.http_req_duration.values['p(95)'].toFixed(2)
    : 'N/A';
  const overallAvg = data.metrics.http_req_duration
    ? data.metrics.http_req_duration.values.avg.toFixed(2)
    : 'N/A';

  const authP95 = data.metrics.gateway_auth_me_ms ? data.metrics.gateway_auth_me_ms.values['p(95)'].toFixed(2) : 'N/A';
  const salesP95 = data.metrics.gateway_sales_leads_ms ? data.metrics.gateway_sales_leads_ms.values['p(95)'].toFixed(2) : 'N/A';
  const vehicleP95 = data.metrics.gateway_vehicle_models_ms ? data.metrics.gateway_vehicle_models_ms.values['p(95)'].toFixed(2) : 'N/A';
  const workshopP95 = data.metrics.gateway_workshop_bays_ms ? data.metrics.gateway_workshop_bays_ms.values['p(95)'].toFixed(2) : 'N/A';
  const partsP95 = data.metrics.gateway_parts_list_ms ? data.metrics.gateway_parts_list_ms.values['p(95)'].toFixed(2) : 'N/A';
  const financeP95 = data.metrics.gateway_finance_report_ms ? data.metrics.gateway_finance_report_ms.values['p(95)'].toFixed(2) : 'N/A';

  const passed =
    Number(failRate) < 1 &&
    Number(overallP95) < 500 &&
    Number(authP95) < 500 &&
    Number(salesP95) < 500 &&
    Number(vehicleP95) < 500 &&
    Number(workshopP95) < 500 &&
    Number(partsP95) < 500 &&
    Number(financeP95) < 500;

  const banner = [
    '',
    '========================================================================',
    '  MEKONG AUTO 3S - KẾT QUẢ KIỂM THỬ CHỊU TẢI K6 (MINH CHỨNG EVD_02)',
    '========================================================================',
    `  Mã kịch bản             : TC_PERF_01 (API Gateway :8080 + 6 Microservices)`,
    `  Mục tiêu Gateway        : ${BASE_URL}`,
    `  Tải đỉnh / Thời lượng   : ${PEAK_VUS} VUs / 25s (ramping-vus)`,
    `  Tổng số HTTP request    : ${totalReqs} requests (${rps} req/s)`,
    `  Tỷ lệ lỗi (failed rate) : ${failRate}%  (Ngưỡng SLA: < 1.00%)`,
    `  Độ trễ toàn cục avg/p95 : ${overallAvg} ms / ${overallP95} ms (Ngưỡng SLA: p95 < 500 ms)`,
    '  --- Độ trễ p(95) theo từng Microservice qua Gateway ---',
    `    [1] Identity  (/api/v1/auth/me)                  : ${authP95} ms`,
    `    [2] Sales     (/api/v1/sales/leads)              : ${salesP95} ms`,
    `    [3] Vehicle   (/api/v1/vehicles/catalog/models)  : ${vehicleP95} ms`,
    `    [4] Workshop  (/api/v1/services/service-bays)    : ${workshopP95} ms`,
    `    [5] Parts     (/api/v1/parts)                    : ${partsP95} ms`,
    `    [6] Finance   (/api/v1/finance/reports/collections): ${financeP95} ms`,
    '------------------------------------------------------------------------',
    `  KẾT LUẬN NGHIỆM THU     : ${passed ? 'ĐẠT 100% SLA (PASS - GATEWAY & 6 SERVICES ỔN ĐỊNH DƯỚI TẢI)' : 'CHƯA ĐẠT SLA (CẦN KIỂM TRA BOTTLENECK)'}`,
    '========================================================================',
    '',
  ].join('\n');

  return { stdout: banner };
}
