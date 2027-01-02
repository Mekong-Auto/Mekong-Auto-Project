const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const axios = require('axios');
const ts = require('typescript');

const vin = 'RL4BZ3CDX00000001';
const customerId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const advisorId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const foremanId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const cardId = '33333333-3333-3333-3333-333333333333';
const card = { id: cardId, jobCardNumber: 'JC-TEST', vin, status: 'INTAKE', intakePhotos: [] };

function loadWorkshopModule(name, globals) {
  const filename = join(__dirname, '../src/services', `${name}.ts`);
  const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  const exports = {};
  runInNewContext(outputText, { exports, ...globals }, { filename });
  return exports;
}

function loadServiceModule(moduleName, respond, {
  formData = FormData, host = 'localhost', baseURL = `http://${host}:8084/api/v1`,
  technicianId = 'dddddddd-dddd-dddd-dddd-dddddddddddd',
  platform = 'android', iosBaseURL, dev = true, identity = {},
  configuredAdvisorId = advisorId, appointmentIntake = false,
} = {}) {
  const globals = {
    URL,
    btoa,
    Blob,
    FormData: formData,
    __DEV__: dev,
    process: { env: {
      EXPO_PUBLIC_USE_WORKSHOP_INTAKE_API: 'true',
      EXPO_PUBLIC_USE_WORKSHOP_APPOINTMENT_INTAKE: String(appointmentIntake),
      EXPO_PUBLIC_WORKSHOP_SERVICE_URL: baseURL,
      EXPO_PUBLIC_WORKSHOP_IOS_SERVICE_URL: iosBaseURL,
      EXPO_PUBLIC_WORKSHOP_ADVISOR_ID: configuredAdvisorId,
      EXPO_PUBLIC_WORKSHOP_FOREMAN_ID: foremanId,
      EXPO_PUBLIC_USE_WORKSHOP_TECH_API: 'true',
      EXPO_PUBLIC_WORKSHOP_TECHNICIAN_ID: technicianId,
    } },
    require: (name) => {
      if (name === 'react-native') return { Platform: { OS: platform } };
      if (name === './axiosClient') return identity;
      if (name === './workshopIntakeService') return loadWorkshopModule('workshopIntakeService', globals);
      assert.equal(name, 'axios');
      if (!respond) return axios;
      return {
        create: () => ({ request: async (config) => ({ data: await respond(config) }) }),
        isAxiosError: (error) => error?.isAxiosError === true,
      };
    },
  };
  return loadWorkshopModule(moduleName, globals);
}

function loadService(respond, settings) {
  return loadServiceModule('workshopIntakeService', respond, settings).workshopIntakeService;
}

test('describes assignment separately from opening a Job Card or failing to load its work', () => {
  const { describeAssignment } = loadWorkshopModule('../utils/workshopDisplay', {});
  const assigned = { technicianId: advisorId };
  const waiting = { technicianId: null };
  assert.match(describeAssignment(null), /Chưa tải được/);
  assert.match(describeAssignment([]), /Chưa có hạng mục/);
  assert.match(describeAssignment([waiting]), /Chờ Quản đốc phân công/);
  assert.match(describeAssignment([waiting, assigned]), /1\/2/);
  assert.match(describeAssignment([assigned, assigned]), /2\/2/);
});

test('reads the saved Job Card tasks with their assignment and checks the card boundary', async () => {
  const task = {
    id: '99999999-9999-9999-9999-999999999999', jobCardId: cardId,
    taskName: 'Kiểm tra phanh', status: 'PENDING', technicianId: null, bayId: null,
  };
  let tasks = [task];
  const service = loadService(({ url, auth }) => {
    assert.equal(auth.username, 'advisor');
    if (url === '/services/service-bays') return [];
    assert.equal(url, `/services/job-cards/${cardId}/tasks`);
    return tasks;
  });
  await service.signIn('advisor', 'advisor-test-password');
  const [unassigned] = await service.getJobCardTasks(cardId);
  assert.equal(unassigned.technicianId, null);
  assert.equal(unassigned.bayId, null);

  tasks = [{ ...task, status: 'IN_PROGRESS', technicianId: advisorId, technicianName: 'Kỹ thuật viên A', bayId: 2, bayNumber: 'BAY-02' }];
  const [assigned] = await service.getJobCardTasks(cardId);
  assert.equal(assigned.status, 'IN_PROGRESS');
  assert.equal(assigned.technicianName, 'Kỹ thuật viên A');
  assert.equal(assigned.bayNumber, 'BAY-02');

  tasks = [{ ...task, jobCardId: customerId }];
  await assert.rejects(service.getJobCardTasks(cardId), /không hợp lệ/i);
  tasks = [];
  assert.equal((await service.getJobCardTasks(cardId)).length, 0);
});

test('reads Workshop quotations for one card and preserves server-priced parts and reservation timestamps', async () => {
  const quoteId = '55555555-5555-5555-5555-555555555555';
  const base = {
    id: quoteId, jobCardId: cardId, status: 'APPROVED', quotationVersion: 2, current: true,
    totalLaborCost: 350000, totalPartsCost: 480000, taxAmount: 83000, grandTotal: 913000,
    createdAt: '2026-12-03T08:00:00+07:00', sentAt: '2026-12-03T08:10:00+07:00',
    customerApprovedAt: '2026-12-03T08:15:00+07:00', partsReservedAt: '2026-12-03T08:15:00+07:00',
    partsItems: JSON.stringify([{ partNumber: 'PT-000001', partName: 'Má phanh mẫu', quantity: 2, unitPrice: 240000 }]),
  };
  const old = { ...base, id: customerId, current: false, quotationVersion: 1,
    createdAt: '2026-12-02T08:00:00+07:00', partsItems: '[]' };
  let response = [old, base];
  const signal = new AbortController().signal;
  const service = loadService(({ url, auth, signal: requestSignal }) => {
    assert.equal(auth.username, 'service.advisor');
    if (url === '/services/service-bays') return [];
    assert.equal(url, `/services/job-cards/${cardId}/quotations`);
    assert.equal(requestSignal, signal);
    return response;
  });

  await service.signIn('service.advisor', 'fixture');
  const [latest, previous] = await service.getJobCardQuotations(cardId, signal);
  assert.equal(latest.quotationVersion, 2);
  assert.equal(latest.parts[0].unitPrice, 240000);
  assert.equal(latest.partsReservedAt, base.partsReservedAt);
  assert.equal(latest.grandTotal, 913000);
  assert.equal(previous.parts, null);

  response = [{ ...base, jobCardId: advisorId }];
  await assert.rejects(service.getJobCardQuotations(cardId, signal), /không hợp lệ/i);
  response = [{ ...base, partsItems: '{' }];
  assert.equal((await service.getJobCardQuotations(cardId, signal))[0].parts, null);
});

test('uses the iPhone Workshop URL and rewrites dev photo hosts without changing the Android URL', async () => {
  const settings = {
    baseURL: 'http://10.0.2.2:8084/api/v1',
    iosBaseURL: 'http://192.168.10.10:8084/api/v1',
  };
  const photo = 'http://10.0.2.2:9000/mekong-workshop/front.jpg';
  const otherPhoto = 'https://storage.example.com/workshop/front.jpg';
  const respond = async ({ baseURL, url }) => {
    assert.equal(baseURL, settings.iosBaseURL);
    if (url === '/services/service-bays') return [];
    assert.equal(url, `/services/job-cards/${cardId}`);
    return { ...card, intakePhotos: [photo, otherPhoto] };
  };
  const ios = loadService(respond, { ...settings, platform: 'ios' });
  await ios.signIn('advisor', 'advisor-test-password');
  const stored = await ios.getJobCard(cardId);
  assert.equal(stored.intakePhotos[0], 'http://192.168.10.10:9000/mekong-workshop/front.jpg');
  assert.equal(stored.intakePhotos[1], otherPhoto);

  for (const flags of [{ platform: 'android' }, { platform: 'ios', dev: false }]) {
    const { workshopBaseUrl } = loadServiceModule('workshopIntakeService', null, { ...settings, ...flags });
    assert.equal(workshopBaseUrl(), settings.baseURL);
  }
});

test('loads only the configured Workshop technician tasks and updates the real task by UUID', async () => {
  const techId = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
  const taskId = '99999999-9999-9999-9999-999999999999';
  const task = {
    id: taskId, jobCardId: cardId, technicianId: techId, bayId: 2, bayNumber: 'BAY-02',
    taskName: 'Kiểm tra phanh', operationCode: 'BRAKE-INSPECT',
    standardLaborHours: 1.5, hourlyRate: 350000, status: 'DISPATCHED',
  };
  const photo = 'http://localhost:9000/workshop/front.png';
  let statusUpdated = false;
  const { workshopTechnicianService: service } = loadServiceModule('workshopTechnicianService', (config) => {
    assert.equal(config.auth.username, 'technician');
    assert.equal(config.auth.password, 'tech-test-password');
    if (config.url === '/services/job-cards/technician-tasks') {
      assert.equal(config.params.technicianId, techId);
      assert.equal(config.params.includeFinished, true);
      assert.equal(config.params.size, 200);
      return [task, { ...task, id: cardId, technicianId: advisorId }];
    }
    if (config.url === `/services/job-cards/${cardId}`) {
      return { ...card, intakePhotos: [photo], intakeOdometer: 12000, fuelLevel: 'HALF' };
    }
    if (config.url === `/services/vehicles/${vin}`) return { vin, licensePlate: '51A-TEST01' };
    if (config.method === 'PATCH') {
      assert.equal(config.url, `/services/job-cards/${cardId}/tasks/${taskId}/status`);
      assert.equal(config.params.status, 'IN_PROGRESS');
      statusUpdated = true;
      return { ...task, status: 'IN_PROGRESS', startedAt: '2026-11-20T08:15:00' };
    }
    assert.fail(`Unexpected request: ${config.url}`);
  }, { host: '10.0.2.2' });

  await assert.rejects(service.getTechnicianTasks(), /đăng nhập/i);
  await service.signIn('technician', 'tech-test-password');
  assert.equal(service.socketConnection().url, 'ws://10.0.2.2:8084/ws/service-progress');
  assert.equal(service.socketConnection().authorization, `Basic ${btoa('technician:tech-test-password')}`);
  const summaries = await service.getTechnicianTasks();
  const tasks = await service.getTaskDetails(summaries);
  assert.equal(tasks.length, 1);
  const [assigned] = tasks;
  assert.equal(assigned.task_id, taskId);
  assert.equal(assigned.job_card_id, cardId);
  assert.equal(assigned.operation_code, 'BRAKE-INSPECT');
  assert.equal(assigned.license_plate, '51A-TEST01');
  assert.equal(assigned.intake_images[0], 'http://10.0.2.2:9000/workshop/front.png');
  await assert.rejects(service.updateTaskStatus({ ...assigned, technician_id: advisorId }, 'IN_PROGRESS'), /phân công/i);
  const updated = await service.updateTaskStatus(assigned, 'IN_PROGRESS');
  assert.equal(statusUpdated, true);
  assert.equal(updated.started_at, '08:15');
  assert.equal(updated.status, 'IN_PROGRESS');
  assert.equal(updated.license_plate, '51A-TEST01');
  service.signOut();
  await assert.rejects(service.getTechnicianTasks(), /đăng nhập/i);
});

test('Workshop technician loads history summaries and only looks up the requested cards', async () => {
  const technicianId = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
  const records = Array.from({ length: 2500 }, (_, index) => ({
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    jobCardId: `10000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    technicianId,
    taskName: 'Kiểm tra phanh',
    standardLaborHours: 1,
    hourlyRate: 350000,
    status: index === 2499 ? 'DISPATCHED' : 'FINISHED',
  }));
  const loadedCardIds = [];
  const { workshopTechnicianService: service } = loadServiceModule('workshopTechnicianService', (config) => {
    if (config.url.endsWith('/technician-tasks')) return records;
    const id = config.url.split('/').at(-1);
    loadedCardIds.push(id);
    return { id, jobCardNumber: 'JC-TEST' };
  }, { technicianId });

  await service.signIn('technician', 'tech-test-password');
  const summaries = await service.getTechnicianTasks();
  assert.equal(summaries.length, 2500);
  assert.equal(loadedCardIds.length, 0);
  const [newAssignment] = await service.getTaskDetails([summaries.at(-1)]);
  assert.equal(newAssignment.job_card_number, 'JC-TEST');
  assert.deepEqual(loadedCardIds, [records.at(-1).jobCardId]);
});

test('Workshop technician sign-in validates UUID and requires a working task endpoint', async () => {
  const { workshopTechnicianService: unconfigured } = loadServiceModule(
    'workshopTechnicianService',
    () => assert.fail('No requests without a technician UUID'),
    { technicianId: '' },
  );
  await assert.rejects(unconfigured.signIn('technician', 'tech-test-password'), /UUID/);

  const { workshopTechnicianService: unavailable } = loadServiceModule('workshopTechnicianService', () => {
    throw { isAxiosError: true, response: { status: 401 } };
  });
  await assert.rejects(unavailable.signIn('technician', 'wrong'), /mật khẩu/i);
  assert.equal(unavailable.hasSession(), false);
});

test('uses Identity ownership for Workshop tasks and gets the latest Bearer token on each socket connection', async () => {
  const technician = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
  let token = 'jwt-one';
  let signedIn = true;
  const identity = {
    USE_IDENTITY_WORKSHOP: true,
    API_BASE_URL: 'https://gateway.test/api/v1',
    requireSecureStaffUrl: (url) => url,
    identitySession: {
      userId: (role) => role === 'TECHNICIAN' && signedIn ? technician : undefined,
      accessToken: async (role) => { assert.equal(role, 'TECHNICIAN'); return token; },
      signOut: async () => { signedIn = false; },
    },
  };
  const { workshopTechnicianService: service, USE_WORKSHOP_TECH_API } = loadServiceModule('workshopTechnicianService', (config) => {
    assert.equal(config.baseURL, identity.API_BASE_URL);
    assert.equal(config.auth, undefined);
    assert.equal(config.headers.Authorization, 'Bearer jwt-one');
    assert.equal(config.url, '/services/job-cards/technician-tasks');
    assert.deepEqual({ ...config.params }, { includeFinished: true, size: 200 });
    return [];
  }, { dev: false, baseURL: '', technicianId: '', identity });
  assert.equal(USE_WORKSHOP_TECH_API, true);
  assert.equal(service.hasSession(), true);
  await service.verifyIdentityAccess();
  const connection = service.socketConnection();
  assert.equal(connection.url, 'wss://gateway.test/ws/service-progress');
  assert.equal(await connection.authorization(), 'Bearer jwt-one');
  token = 'jwt-two';
  assert.equal(await connection.authorization(), 'Bearer jwt-two');
  await service.signOut();
  assert.equal(service.hasSession(), false);
  await assert.rejects(service.getTechnicianTasks(), /đăng nhập/i);
});

test('opens intake from a selected Workshop appointment with Basic Auth and never appends photos to another intake', async () => {
  const appointment = { id: 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', vin, customerId,
    appointmentDate: '2026-12-04T08:00:00+07:00', status: 'BOOKED' };
  let uploads = 0;
  let saved = false;
  const baseURL = 'http://10.0.2.2:8884/api/v1';
  const { workshopIntakeService: service, USE_WORKSHOP_APPOINTMENT_INTAKE } = loadServiceModule('workshopIntakeService', ({
    url, data, auth, baseURL: requestBaseUrl,
  }) => {
    assert.equal(auth.username, 'service.advisor');
    assert.equal(auth.password, 'fixture');
    assert.equal(requestBaseUrl, baseURL);
    if (url === '/services/service-bays') return [];
    if (url === '/services/appointments') return [appointment, { ...appointment, status: 'CANCELLED' }];
    if (url === `/services/job-cards/from-appointment/${appointment.id}`) {
      assert.equal(data.foremanId, foremanId);
      assert.equal(data.intakeOdometer, 10000);
      assert.equal(data.customerId, undefined);
      assert.equal(data.serviceAdvisorId, undefined);
      const existing = saved;
      saved = true;
      return { ...card, customerId, jobCardNumber: existing ? 'JC-NEW' : data.jobCardNumber };
    }
    assert.equal(url, `/services/job-cards/${cardId}/intake-photos`);
    uploads++;
    return { ...card, customerId, jobCardNumber: 'JC-NEW' };
  }, { platform: 'web', baseURL, configuredAdvisorId: '', appointmentIntake: true });
  assert.equal(USE_WORKSHOP_APPOINTMENT_INTAKE, true);
  await service.signIn('service.advisor', 'fixture');
  assert.equal((await service.listIntakeAppointments(vin)).length, 1);
  const draft = { jobCardNumber: 'JC-NEW', appointmentId: appointment.id, vin, customerId,
    odometer: 10000, fuelLevel: 'HALF', milestone: 10000, zones: [], symptoms: 'Kiểm tra xe' };
  const file = new File(['photo'], 'intake.jpg', { type: 'image/jpeg' });
  const attachments = [{ uri: 'file:///intake.jpg', mimeType: 'image/jpeg', fileName: 'intake.jpg', file }];
  await service.saveReception(draft, attachments, null, () => {});
  await assert.rejects(service.saveReception({ ...draft, jobCardNumber: 'JC-OTHER' }, attachments, null, () => {}),
    (error) => error.card?.jobCardNumber === 'JC-NEW');
  assert.equal(uploads, 1);
});

test('enables appointment intake for Identity and only for opted-in Basic dev builds', () => {
  const cases = [
    [{ dev: true }, false],
    [{ dev: true, appointmentIntake: true }, true],
    [{ dev: false, appointmentIntake: true }, false],
    [{ dev: false, identity: { USE_IDENTITY_WORKSHOP: true } }, true],
  ];
  for (const [config, enabled] of cases) {
    const { USE_WORKSHOP_APPOINTMENT_INTAKE } = loadServiceModule('workshopIntakeService', null, config);
    assert.equal(USE_WORKSHOP_APPOINTMENT_INTAKE, enabled);
  }
});

test('Workshop realtime authenticates the handshake and refreshes only on the subscribed topic', async () => {
  const opened = [];
  let refreshes = 0;
  let mockDispatches = 0;
  class FakeSocket {
    static OPEN = 1;
    readyState = 1;
    sent = [];
    constructor(url, protocols, options) {
      opened.push({ url, protocols, options, socket: this });
    }
    send(frame) { this.sent.push(frame); }
    close() { this.readyState = 3; }
  }
  const { socketService } = loadWorkshopModule('socketService', {
    TextEncoder,
    URL,
    WebSocket: FakeSocket,
    setInterval: () => 1,
    clearInterval: () => {},
    process: { env: { EXPO_PUBLIC_USE_MOCK_SOCKET: 'false' } },
    require: (name) => {
      assert.equal(name, './axiosClient');
      return { tokenStorage: { getToken: () => assert.fail('Do not use the JWT session in Workshop dev') } };
    },
  });
  socketService.subscribeProgress(() => mockDispatches++);
  const url = 'ws://10.0.2.2:8084/ws/service-progress';
  await socketService.connect({ url, authorization: 'Basic test', onTaskChange: () => refreshes++ });
  const [connection] = opened;
  assert.equal(connection.url, url);
  assert.equal(connection.options.headers.Authorization, 'Basic test');
  const ws = connection.socket;
  ws.onopen();
  ws.onmessage({ data: 'CONNECTED\nversion:1.2\n\n\0' });
  assert.match(ws.sent[1], /destination:\/topic\/service-progress/);
  ws.onmessage({ data: 'MESSAGE\ndestination:/topic/other\n\n{}\0' });
  assert.equal(refreshes, 0);
  ws.onmessage({ data: '\nMESSAGE\ndestination:/topic/service-progress\n\n{}\0' });
  assert.equal(refreshes, 1);
  assert.equal(mockDispatches, 0);
  socketService.disconnect();
  ws.onmessage?.({ data: 'MESSAGE\ndestination:/topic/service-progress\n\n{}\0' });
  assert.equal(refreshes, 1);
});

test('recognizes the Workshop seed VINs in demo and reports an unknown VIN as demo data', async () => {
  const { workshopService } = loadWorkshopModule('workshopService', {
    setTimeout: (callback) => callback(),
    require: (name) => {
      assert.equal(name, './axiosClient');
      return { USE_MOCK_API: true };
    },
  });
  const vios = await workshopService.getVehicleByVin(vin);
  assert.equal(vios.model, 'Vios');
  assert.equal((await workshopService.checkRecallByVin(vin)).campaign_code, 'RC-2026-TAKATA-01');

  const fortunerVin = 'RL4BZ3CDX00000050';
  assert.equal((await workshopService.getVehicleByVin(fortunerVin)).model, 'Fortuner');
  assert.equal(await workshopService.checkRecallByVin(fortunerVin), null);
  await assert.rejects(workshopService.getVehicleByVin('RL4BZ3CDX00000000'), /dữ liệu demo/i);

  // Gói 3: demo tasks use seeded Toyota WMI VINs & RC-2026-TAKATA-01, and live branches fail closed
  const demoTasks = await workshopService.getTechnicianTasks(true);
  assert.ok(demoTasks.length >= 2);
  assert.ok(demoTasks.every((t) => /^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$/.test(t.vin)));
  assert.ok(demoTasks.some((t) => t.task_name.includes('RC-2026-TAKATA-01')));
  await assert.rejects(workshopService.getVehicleByVin(vin, false), /chế độ dữ liệu mẫu/i);
  await assert.rejects(workshopService.getTechnicianTasks(false), /chế độ dữ liệu mẫu/i);
});

test('authenticates Workshop and maps VIN and recall responses', async () => {
  const service = loadService(({ url, auth }) => {
    assert.equal(auth.username, 'advisor');
    assert.equal(auth.password, 'dev-password');
    switch (url) {
      case '/services/service-bays': return [];
      case `/services/vehicles/${vin}`:
        return {
          vin, brand: 'Toyota', model: 'Vios', licensePlate: '51A-TEST01',
          productionYear: 2026, currentMileage: 15000,
          customerName: 'Nguyễn Văn An', customerPhone: '0908111222',
        };
      case `/services/recalls/check/${vin}`:
        return { recallFound: true, campaigns: [{ campaignId: 'RC-01', campaignName: 'Airbag' }] };
      default: assert.fail(`Unexpected request ${url}`);
    }
  });
  await assert.rejects(service.getVehicleByVin(vin), /đăng nhập/i);
  await service.signIn('advisor', 'dev-password');
  const vehicle = await service.getVehicleByVin(vin.toLowerCase());
  assert.equal(vehicle.current_mileage, 15000);
  assert.equal(vehicle.license_plate, '51A-TEST01');
  assert.equal(vehicle.customer_name, 'Nguyễn Văn An');
  assert.equal(vehicle.customer_phone, '0908111222');
  const recalls = await service.checkRecallByVin(vin);
  assert.equal(recalls[0].campaign_code, 'RC-01');
  assert.equal(recalls[0].title, 'Airbag');
  service.signOut();
  await assert.rejects(service.getVehicleByVin(vin), /đăng nhập/i);
});

test('creates an explicitly assigned Workshop vehicle and maps the saved owner for intake', async () => {
  let writes = 0;
  const service = loadService(({ url, auth, method, data }) => {
    if (url === '/services/service-bays') return [];
    assert.equal(url, '/services/customer-vehicles');
    assert.equal(method, 'POST');
    assert.equal(auth.username, 'advisor');
    assert.equal(data.vin, vin);
    assert.equal(data.customerId, customerId);
    assert.equal(data.licensePlate, '51A-TEST01');
    assert.equal(data.brand, 'Toyota');
    assert.equal(data.model, 'Vios');
    assert.equal(data.productionYear, 2026);
    assert.equal(data.currentMileage, 0);
    writes++;
    return data;
  });
  await service.signIn('advisor', 'dev-password');
  const draft = {
    vin: vin.toLowerCase(), customerId, licensePlate: ' 51a-test01 ',
    brand: ' Toyota ', model: ' Vios ', productionYear: 2026, currentMileage: 0,
  };
  await assert.rejects(service.createVehicle({ ...draft, customerId: '' }), /UUID/);
  assert.equal(writes, 0);
  const saved = await service.createVehicle(draft);
  assert.equal(saved.vin, vin);
  assert.equal(saved.customer_id, customerId);
  assert.equal(saved.current_mileage, 0);
  assert.equal(writes, 1);
});

test('keeps a missing VIN distinct from failed authorization and handles a duplicate create', async () => {
  let lookupStatus = 404;
  const httpError = (status) => ({ isAxiosError: true, response: { status } });
  const service = loadService(({ url, method }) => {
    if (url === '/services/service-bays') return [];
    if (method === 'POST') throw httpError(409);
    throw httpError(lookupStatus);
  });
  await service.signIn('advisor', 'dev-password');
  await assert.rejects(service.getVehicleByVin(vin), { status: 404 });
  lookupStatus = 403;
  await assert.rejects(service.getVehicleByVin(vin), /chưa có quyền/i);
  await assert.rejects(service.createVehicle({
    vin, customerId, licensePlate: '51A-TEST01', brand: 'Toyota',
    model: 'Vios', productionYear: 2026, currentMileage: 0,
  }), { status: 409, message: /tra cứu lại/i });
});

test('resumes a failed photo upload on the saved card and reopens it', async () => {
  let creates = 0;
  let attempts = 0;
  const uploaded = [];
  const service = loadService(({ url, method, data }) => {
    if (url === '/services/service-bays') return [];
    if (url === '/services/job-cards' && method === 'POST') {
      creates++;
      assert.equal(data.jobCardNumber, card.jobCardNumber);
      assert.equal(data.vin, vin);
      assert.equal(data.customerId, customerId);
      assert.equal(data.serviceAdvisorId, advisorId);
      assert.equal(data.foremanId, foremanId);
      assert.equal(data.intakeOdometer, 15100);
      assert.equal(data.fuelLevel, 'HALF');
      assert.match(data.initialSymptoms, /10000 km/);
      assert.match(data.initialSymptoms, /Cản trước/);
      assert.equal(data.intakeImages, undefined);
      return card;
    }
    if (url === `/services/job-cards/${cardId}/intake-photos`) {
      const file = data.get('files');
      assert.equal(file.type, 'image/jpeg');
      attempts++;
      if (attempts === 2) throw new Error('upload failed');
      uploaded.push(`http://localhost:9000/photos/${file.name}`);
      return { ...card, intakePhotos: [...uploaded] };
    }
    if (url === `/services/job-cards/${cardId}`) return { ...card, intakePhotos: uploaded };
    assert.fail(`Unexpected request ${url}`);
  });
  await service.signIn('advisor', 'dev-password');
  const payload = {
    jobCardNumber: card.jobCardNumber, vin, customerId, odometer: 15100, fuelLevel: 'HALF', milestone: 10000,
    zones: ['Cản trước'], symptoms: 'Kiểm tra phanh',
  };
  const photos = ['first.jpg', 'second.jpg'].map((name) => ({
    uri: `blob:${name}`, fileName: name, mimeType: 'image/jpeg',
    file: new File(['test'], name, { type: 'image/jpeg' }),
  }));
  let progress = null;
  const update = (value) => { progress = value; };

  await assert.rejects(service.saveReception(payload, photos, progress, update), /upload failed/);
  assert.equal(progress.card.id, cardId);
  assert.equal(progress.nextPhoto, 1);
  const saved = await service.saveReception(payload, photos, progress, update);
  assert.equal(saved.id, cardId);
  assert.equal(creates, 1);
  assert.equal(attempts, 3);
  assert.equal(progress.nextPhoto, 2);
  assert.deepEqual((await service.getJobCard(cardId)).intakePhotos, [
    'http://localhost:9000/photos/first.jpg', 'http://localhost:9000/photos/second.jpg',
  ]);
});

test('recovers a committed card after a lost response and sends the native photo to it', async () => {
  class NativeFormData {
    append(key, file) { this.part = { key, file }; }
  }
  let created = false;
  const service = loadService(({ url, method, params, data }) => {
    if (url === '/services/service-bays') return [];
    if (url === '/services/job-cards' && method === 'POST') {
      assert.equal(data.jobCardNumber, card.jobCardNumber);
      assert.equal(created, false);
      created = true;
      throw new Error('response lost');
    }
    if (url === '/services/job-cards') {
      assert.equal(params.vin, vin);
      return [card];
    }
    if (url === `/services/job-cards/${cardId}/intake-photos`) {
      assert.equal(data.part.key, 'files');
      assert.equal(data.part.file.uri, 'file:///intake.JPG');
      assert.equal(data.part.file.type, 'image/jpeg');
      assert.equal(data.part.file.name, 'intake.jpg');
      return { ...card, intakePhotos: ['http://localhost:9000/photos/intake.jpg'] };
    }
    assert.fail(`Unexpected request ${url}`);
  }, { formData: NativeFormData, host: '10.0.2.2' });
  await service.signIn('advisor', 'dev-password');
  const saved = await service.saveReception({
    jobCardNumber: card.jobCardNumber, vin, customerId, odometer: 15000, fuelLevel: 'FULL',
    milestone: 20000, zones: [], symptoms: 'Bảo dưỡng',
  }, [{ uri: 'file:///intake.JPG' }], null, () => {});
  assert.equal(saved.id, cardId);
  assert.equal(saved.intakePhotos[0], 'http://10.0.2.2:9000/photos/intake.jpg');
});

test('saves, retries and reopens a Workshop intake through HTTP and multipart', async (t) => {
  const photoBytes = Buffer.from('synthetic intake photo');
  const authorization = `Basic ${Buffer.from('advisor:dev-password').toString('base64')}`;
  let storedCard;
  let storedPhoto;
  let creates = 0;
  let uploads = 0;
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      const root = '/api/v1/services';
      const cardPath = `${root}/job-cards/${cardId}`;
      const json = (data, status = 200) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data));
      };
      if (url.pathname === '/photos/intake.jpg') {
        res.writeHead(200, { 'Content-Type': 'image/jpeg' }).end(storedPhoto);
        return;
      }
      assert.equal(req.headers.authorization, authorization);

      if (url.pathname === `${root}/service-bays`) return json([]);
      if (url.pathname === `${root}/vehicles/${vin}`) {
        return json({ vin, model: 'Vios', licensePlate: '51A-TEST01', currentMileage: 15000 });
      }
      if (url.pathname === `${root}/recalls/check/${vin}`) {
        return json({ recallFound: true, campaigns: [{ campaignId: 'RC-01', campaignName: 'Airbag' }] });
      }
      if (url.pathname === `${root}/appointments`) {
        assert.equal(url.searchParams.get('vin'), vin);
        return json([{ customerId, status: 'ARRIVED' }]);
      }
      if (url.pathname === `${root}/job-cards` && req.method === 'POST') {
        creates++;
        const body = await new Response(req).json();
        assert.equal(body.customerId, customerId);
        assert.equal(body.intakeOdometer, 15100);
        assert.match(body.initialSymptoms, /Cản trước/);
        storedCard = { ...body, id: cardId, status: 'INTAKE', intakePhotos: [] };
        return json(storedCard, 201);
      }
      if (url.pathname === `${cardPath}/intake-photos` && req.method === 'POST') {
        uploads++;
        const form = await new Response(req, {
          headers: { 'Content-Type': req.headers['content-type'] },
        }).formData();
        const photo = form.get('files');
        assert.equal(photo.name, 'intake.jpg');
        assert.equal(photo.type, 'image/jpeg');
        assert.deepEqual(Buffer.from(await photo.arrayBuffer()), photoBytes);
        if (uploads === 1) return json({ message: 'Storage unavailable' }, 503);
        storedPhoto = Buffer.from(await photo.arrayBuffer());
        storedCard.intakePhotos.push(`http://localhost:${server.address().port}/photos/intake.jpg`);
        return json(storedCard);
      }
      if (url.pathname === `${root}/job-cards`) {
        assert.equal(url.searchParams.get('vin'), vin);
        return json(storedCard ? [storedCard] : []);
      }
      if (url.pathname === cardPath) return json(storedCard);
      assert.fail(`Unexpected request ${req.method} ${url.pathname}`);
    } catch (error) {
      t.diagnostic(error.stack);
      res.writeHead(500).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const origin = `http://127.0.0.1:${server.address().port}`;
  const service = loadService(null, { baseURL: `${origin}/api/v1` });
  await service.signIn('advisor', 'dev-password');
  assert.equal((await service.getVehicleByVin(vin)).model, 'Vios');
  assert.equal((await service.checkRecallByVin(vin))[0].campaign_code, 'RC-01');
  assert.equal(await service.getAppointmentCustomerId(vin), customerId);

  const draft = {
    jobCardNumber: 'JC-HTTP-TEST', vin, customerId, odometer: 15100, fuelLevel: 'HALF',
    milestone: 10000, zones: ['Cản trước'], symptoms: 'Kiểm tra phanh',
  };
  const photos = [{ uri: 'blob:intake', file: new File([photoBytes], 'intake.jpg', { type: 'image/jpeg' }) }];
  let progress = null;
  const update = (value) => { progress = value; };
  await assert.rejects(service.saveReception(draft, photos, progress, update), /HTTP 503/);
  assert.equal(progress.card.id, cardId);
  await service.saveReception(draft, photos, progress, update);
  assert.equal(creates, 1);
  assert.equal(uploads, 2);

  const [saved] = await service.listJobCards(vin);
  const reopened = await service.getJobCard(saved.id);
  assert.equal(reopened.jobCardNumber, draft.jobCardNumber);
  const response = await fetch(reopened.intakePhotos[0]);
  assert.ok(response.ok);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), photoBytes);
});

test('supports new Workshop appointment statuses, transitions to ARRIVED, receptions handoff, CANCELLED tasks and ApiError codes', async () => {
  const pendingAppt = {
    id: '11111111-1111-4111-8111-111111111001', vin, customerId,
    appointmentCode: 'APT-001', appointmentDate: '2026-12-09T09:00:00', status: 'PENDING_CONFIRMATION',
  };
  const confirmedAppt = {
    id: '11111111-1111-4111-8111-111111111002', vin, customerId,
    appointmentCode: 'APT-002', appointmentDate: '2026-12-09T10:00:00', status: 'CONFIRMED',
  };
  const arrivedAppt = {
    id: '11111111-1111-4111-8111-111111111003', vin, customerId,
    appointmentCode: 'APT-003', appointmentDate: '2026-12-09T11:00:00', status: 'ARRIVED',
    punctualityStatus: 'LATE', lateMinutes: 20,
  };
  const receptionId = '22222222-2222-4222-8222-222222222001';
  const steps = [];
  const service = loadService(({ method, url, data }) => {
    steps.push(`${method ?? 'GET'} ${url}`);
    if (url === '/services/service-bays') return [];
    if (url === '/services/appointments') {
      return [
        pendingAppt,
        confirmedAppt,
        arrivedAppt,
        { ...confirmedAppt, id: '11111111-1111-4111-8111-111111111004', status: 'NO_SHOW' },
        { ...confirmedAppt, id: '11111111-1111-4111-8111-111111111005', status: 'CANCELLED' },
      ];
    }
    if (url === `/services/appointments/${pendingAppt.id}/confirm`) return { ...pendingAppt, status: 'CONFIRMED' };
    if (url === `/services/appointments/${pendingAppt.id}/arrived`) return { ...pendingAppt, status: 'ARRIVED' };
    if (url === `/services/job-cards/from-appointment/${pendingAppt.id}`) {
      return { ...card, customerId, jobCardNumber: data.jobCardNumber };
    }
    if (url === `/services/job-cards/${cardId}/intake-photos`) {
      return { ...card, customerId, jobCardNumber: 'JC-NEW-WORKFLOW' };
    }
    if (url === '/services/receptions') {
      return {
        data: [{
          id: receptionId, receptionNumber: 'REC-2026-001', type: 'APPOINTMENT', status: 'RECEIVED',
          vin, itemCount: 2,
        }],
        totalElements: 1,
      };
    }
    if (url === `/services/job-cards/from-reception/${receptionId}`) {
      assert.equal(data.foremanId, foremanId);
      return { ...card, customerId, jobCardNumber: 'JC-FROM-REC' };
    }
    if (url === `/services/job-cards/${cardId}/tasks`) {
      return [{
        id: '99999999-9999-9999-9999-999999999999', jobCardId: cardId,
        taskName: 'Thay má phanh phát sinh', taskType: 'REPAIR', approvalStatus: 'PENDING_APPROVAL',
        status: 'CANCELLED', technicianId: null, bayId: null, standardLaborHours: 1, hourlyRate: 350000,
      }];
    }
    if (url === `/services/recalls/check/${vin}`) {
      return {
        recallFound: true,
        campaigns: [
          { campaignId: 'RC-ACTIVE', campaignName: 'Túi khí', remedyType: 'INSPECT_AND_REPLACE', laborHours: 1.5, completionStatus: 'NOT_STARTED' },
          { campaignId: 'RC-DONE', campaignName: 'Đã xử lý', remedyType: 'REPLACE_ALL', completionStatus: 'COMPLETED' },
        ],
      };
    }
    if (url === `/services/job-cards/${customerId}/tasks`) {
      throw { isAxiosError: true, response: { status: 409, data: { code: 'JOB_CARD_QUOTATION_LOCKED', message: 'Locked' } } };
    }
    assert.fail(`Unexpected request ${method ?? 'GET'} ${url}`);
  });

  await service.signIn('advisor', 'dev-password');
  const appointments = await service.listIntakeAppointments(vin);
  assert.deepEqual(appointments.map((item) => item.status), ['PENDING_CONFIRMATION', 'CONFIRMED', 'ARRIVED']);
  assert.equal(appointments[2].punctualityStatus, 'LATE');

  const file = new File(['photo'], 'intake.webp', { type: 'image/webp' });
  await service.saveReception({
    jobCardNumber: 'JC-NEW-WORKFLOW', appointmentId: pendingAppt.id, appointmentStatus: 'PENDING_CONFIRMATION',
    vin, customerId, odometer: 15000, fuelLevel: 'HALF', milestone: 10000, zones: [], symptoms: 'Bảo dưỡng',
  }, [{ uri: 'blob:intake.webp', fileName: 'intake.webp', mimeType: 'image/webp', file }], null, () => {});
  assert.ok(steps.includes(`PATCH /services/appointments/${pendingAppt.id}/confirm`));
  assert.ok(steps.includes(`PATCH /services/appointments/${pendingAppt.id}/arrived`));
  assert.ok(steps.includes(`POST /services/job-cards/from-appointment/${pendingAppt.id}`));

  const receptions = await service.listReceptionsByVin(vin);
  assert.equal(receptions.length, 1);
  assert.equal(receptions[0].receptionNumber, 'REC-2026-001');
  const fromRec = await service.createJobCardFromReception(receptionId);
  assert.equal(fromRec.jobCardNumber, 'JC-FROM-REC');

  const [cancelledTask] = await service.getJobCardTasks(cardId);
  assert.equal(cancelledTask.status, 'CANCELLED');
  assert.equal(cancelledTask.approvalStatus, 'PENDING_APPROVAL');

  const recalls = await service.checkRecallByVin(vin);
  assert.equal(recalls[0].remedy_type, 'INSPECT_AND_REPLACE');
  assert.equal(recalls[0].labor_hours, 1.5);
  assert.equal(recalls[0].is_serviced, false);
  assert.equal(recalls[1].is_serviced, true);

  await assert.rejects(service.getJobCardTasks(customerId), {
    status: 409,
    code: 'JOB_CARD_QUOTATION_LOCKED',
    message: /báo giá/i,
  });
});

test('live release APK env uses Identity Bearer JWT instead of Basic Auth for Workshop Intake and Technician (ENV-MOB-01)', async () => {
  const gatewayUrl = 'https://api.mekongauto3s.id.vn/api/v1';
  const liveEnv = {
    EXPO_PUBLIC_USE_MOCK_API: 'false',
    EXPO_PUBLIC_USE_MOCK_SOCKET: 'false',
    EXPO_PUBLIC_USE_WORKSHOP_INTAKE_API: 'true',
    EXPO_PUBLIC_USE_WORKSHOP_TECH_API: 'true',
    EXPO_PUBLIC_API_BASE_URL: gatewayUrl,
    EXPO_PUBLIC_WORKSHOP_SERVICE_URL: gatewayUrl,
    EXPO_PUBLIC_WORKSHOP_FOREMAN_ID: foremanId,
  };
  const seenAuth = [];
  const adapter = async (config) => {
    if (config.url.endsWith('/auth/internal/login')) {
      return {
        config, status: 200,
        data: { data: {
          accessToken: 'live-jwt-token', refreshToken: 'live-refresh', expiresIn: 3600, tokenType: 'Bearer',
          user: { id: advisorId, roles: ['SERVICE_ADVISOR'] },
        } },
      };
    }
    seenAuth.push({ url: `${config.baseURL ?? ''}${config.url}`, auth: config.auth, header: config.headers?.Authorization });
    return { config, status: 200, data: [] };
  };
  const axiosModule = loadWorkshopModule('axiosClient', {
    URL,
    __DEV__: false,
    process: { env: liveEnv },
    setTimeout: (callback) => callback(),
    require: (name) => {
      if (name === 'react-native') return { Platform: { OS: 'android' } };
      if (name === 'expo-secure-store') return {};
      assert.equal(name, 'axios');
      return { create: (cfg) => axios.create({ ...cfg, adapter }), isAxiosError: axios.isAxiosError };
    },
  });
  assert.equal(axiosModule.USE_IDENTITY_WORKSHOP, true);
  await axiosModule.identitySession.signIn('service.advisor', 'MekongAuto@2026', ['SERVICE_ADVISOR']);

  const globals = {
    URL, btoa, Blob, FormData, __DEV__: false, process: { env: liveEnv },
    require: (name) => {
      if (name === 'react-native') return { Platform: { OS: 'android' } };
      if (name === './axiosClient') return axiosModule;
      assert.equal(name, 'axios');
      return { create: (cfg) => axios.create({ ...cfg, adapter }), isAxiosError: axios.isAxiosError };
    },
  };
  const intake = loadWorkshopModule('workshopIntakeService', globals);
  const tech = loadWorkshopModule('workshopTechnicianService', {
    ...globals,
    require: (name) => name === './workshopIntakeService' ? intake : globals.require(name),
  });
  assert.equal(intake.USE_WORKSHOP_INTAKE_API, true);
  assert.equal(intake.USE_WORKSHOP_APPOINTMENT_INTAKE, true);
  assert.equal(tech.USE_WORKSHOP_TECH_API, true);

  await intake.workshopIntakeService.verifyIdentityAccess();
  assert.equal(seenAuth.length, 1);
  assert.equal(seenAuth[0].url, `${gatewayUrl}/services/service-bays`);
  assert.equal(seenAuth[0].auth, undefined);
  assert.equal(seenAuth[0].header, 'Bearer live-jwt-token');
});

test('runs full Workshop Reception lifecycle: check-in, walk-in, checking/waiting, item, photo upload, finalize RECEIVED and cancel', async () => {
  const receptionId = '77777777-7777-4777-8777-777777777001';
  const apptId = '77777777-7777-4777-8777-777777777002';
  const baseReception = {
    id: receptionId, receptionCode: 'REC-2026-100', receptionType: 'APPOINTMENT',
    appointmentId: apptId, vin, customerId, status: 'WAITING', items: [], photos: [],
  };
  const calls = [];
  const service = loadService(({ method, url, data }) => {
    calls.push(`${method ?? 'GET'} ${url}`);
    if (url === '/services/service-bays') return [];
    if (url === '/services/receptions/check-in') {
      assert.equal(data.appointmentId, apptId);
      assert.equal(data.note, 'Khách đã tới quầy');
      return baseReception;
    }
    if (url === '/services/receptions/walk-ins') {
      assert.equal(data.vin, vin);
      assert.equal(data.items[0].itemType, 'DIAGNOSTIC');
      assert.equal(data.items[0].name, 'Kiểm tra phanh');
      assert.equal(data.items[0].description, 'Kiểm tra phanh');
      return { ...baseReception, receptionType: 'WALK_IN', status: 'CHECKING' };
    }
    if (url === `/services/receptions/${receptionId}/start-checking`) return { ...baseReception, status: 'CHECKING' };
    if (url === `/services/receptions/${receptionId}/waiting`) return { ...baseReception, status: 'WAITING' };
    if (url === `/services/receptions/${receptionId}/items`) {
      assert.equal(data.itemType, 'DIAGNOSTIC');
      assert.equal(data.name, 'Kiểm tra gầm');
      assert.equal(data.description, 'Kiểm tra gầm');
      return { ...baseReception, status: 'CHECKING', items: [{ id: cardId, itemType: 'DIAGNOSTIC', name: data.name, description: data.description }] };
    }
    if (method === 'PATCH' && url === `/services/receptions/${receptionId}/preliminary-diagnosis`) {
      assert.equal(data.symptoms, 'Phanh kêu khi rà phanh');
      assert.equal(data.findings, 'Đĩa phanh trước mòn nhẹ');
      return { ...baseReception, status: 'CHECKING', preliminarySymptoms: data.symptoms, preliminaryFindings: data.findings };
    }
    if (url === `/services/receptions/${receptionId}/intake-images`) {
      assert.equal(data.get('files').type, 'image/webp');
      return [{ id: cardId, photoUrl: 'http://localhost:9000/workshop/rec.webp', contentType: 'image/webp' }];
    }
    if (url === `/services/receptions/${receptionId}/received`) {
      assert.equal(data.handedOverBy, 'Nguyễn Văn An');
      assert.equal(data.odometerAtReception, 15200);
      assert.equal(data.customerAcknowledged, true);
      assert.deepEqual(Array.from(data.exteriorChecklist), ['Cản trước', 'Mâm & Lốp']);
      return { ...baseReception, status: 'RECEIVED', handedOverBy: data.handedOverBy };
    }
    if (url === `/services/receptions/${receptionId}/cancel`) {
      assert.equal(data.reason, 'Khách đổi lịch');
      return { ...baseReception, status: 'CANCELLED' };
    }
    assert.fail(`Unexpected request ${method ?? 'GET'} ${url}`);
  }, { host: '10.0.2.2' });

  await service.signIn('advisor', 'dev-password');
  const checkedIn = await service.checkInAppointmentToReception(apptId, 'Khách đã tới quầy');
  assert.equal(checkedIn.status, 'WAITING');

  const walkIn = await service.createWalkInReception({
    customerId, vin, licensePlate: '51A-TEST01', initialItemName: 'Kiểm tra phanh',
  });
  assert.equal(walkIn.receptionType, 'WALK_IN');

  assert.equal((await service.startReceptionChecking(receptionId)).status, 'CHECKING');
  assert.equal((await service.returnReceptionToWaiting(receptionId)).status, 'WAITING');
  assert.equal((await service.addReceptionItem(receptionId, 'Kiểm tra gầm')).items.length, 1);
  const diagnosed = await service.updateReceptionPreliminaryDiagnosis(receptionId, {
    symptoms: 'Phanh kêu khi rà phanh',
    findings: 'Đĩa phanh trước mòn nhẹ',
  });
  assert.equal(diagnosed.preliminarySymptoms, 'Phanh kêu khi rà phanh');

  const webp = new File(['img'], 'rec.webp', { type: 'image/webp' });
  const photos = await service.uploadReceptionPhoto(receptionId, { uri: 'blob:rec.webp', fileName: 'rec.webp', mimeType: 'image/webp', file: webp });
  assert.equal(photos[0].url, 'http://10.0.2.2:9000/workshop/rec.webp');

  await assert.rejects(service.finalizeReception(receptionId, {
    handedOverBy: 'Nguyễn Văn An', odometerAtReception: 15200, fuelLevel: 'HALF',
    exteriorChecklist: ['Cản trước'], customerAcknowledged: false,
  }), /ký\/đồng ý/);

  const finalized = await service.finalizeReception(receptionId, {
    handedOverBy: 'Nguyễn Văn An', odometerAtReception: 15200, fuelLevel: 'HALF',
    exteriorChecklist: ['Cản trước', 'Mâm & Lốp'], customerAcknowledged: true,
  });
  assert.equal(finalized.status, 'RECEIVED');

  assert.equal((await service.cancelReception(receptionId, 'Khách đổi lịch')).status, 'CANCELLED');
  assert.equal(calls.length, 10);
});

test('KTV updates technician notes with notes-only payload and Advisor sends DRAFT Workshop quotation with inspection fee', async () => {
  const localTechId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const localTaskId = '88888888-8888-4888-8888-888888888888';
  const quoteId = '99999999-9999-4999-8999-999999999999';
  let patchedNotesPayload = null;
  let sentQuotationUrl = null;

  const { workshopTechnicianService: tech } = loadServiceModule('workshopTechnicianService', (config) => {
    if (config.url === '/services/job-cards/technician-tasks') {
      assert.equal(config.params.includeFinished, true);
      return [{
        id: localTaskId,
        jobCardId: cardId,
        technicianId: localTechId,
        taskName: 'Kiểm tra hệ thống phanh',
        standardLaborHours: 1.5,
        hourlyRate: 350000,
        status: 'IN_PROGRESS',
      }];
    }
    if (config.method === 'PATCH' && config.url === `/services/job-cards/${cardId}/tasks/${localTaskId}`) {
      patchedNotesPayload = { ...config.data };
      return {
        id: localTaskId,
        jobCardId: cardId,
        technicianId: localTechId,
        taskName: 'Kiểm tra hệ thống phanh',
        standardLaborHours: 1.5,
        hourlyRate: 350000,
        status: 'IN_PROGRESS',
        notes: config.data.notes,
      };
    }
    assert.fail(`Unexpected tech request ${config.method ?? 'GET'} ${config.url}`);
  }, { technicianId: localTechId });

  await tech.signIn('technician', 'tech-test-password');
  const [assigned] = await tech.getTechnicianTasks();
  await assert.rejects(tech.updateTaskNotes(assigned, 'a'.repeat(4001)), /4\.000/);
  const noted = await tech.updateTaskNotes(assigned, '  Má phanh trước mòn 70%, đề nghị thay mới  ');
  assert.deepEqual(patchedNotesPayload, { notes: 'Má phanh trước mòn 70%, đề nghị thay mới' });
  assert.equal(noted.notes, 'Má phanh trước mòn 70%, đề nghị thay mới');

  const { workshopIntakeService: intake } = loadServiceModule('workshopIntakeService', ({ method, url }) => {
    if (url === '/services/service-bays') return [];
    if (url === `/services/job-cards/${cardId}/quotations`) {
      return [{
        id: quoteId,
        jobCardId: cardId,
        status: 'DRAFT',
        quotationVersion: 1,
        current: true,
        totalLaborCost: 500000,
        totalPartsCost: 1200000,
        totalInspectionFee: 250000,
        taxAmount: 195000,
        grandTotal: 2145000,
        partsItems: [{ partNumber: 'BRK-01', partName: 'Má phanh trước', quantity: 1, unitPrice: 1200000 }],
      }];
    }
    if (method === 'PATCH' && url === `/services/quotations/${quoteId}/send`) {
      sentQuotationUrl = url;
      return {
        id: quoteId,
        jobCardId: cardId,
        status: 'SENT_TO_CUSTOMER',
        quotationVersion: 1,
        current: true,
        totalLaborCost: 500000,
        totalPartsCost: 1200000,
        totalInspectionFee: 250000,
        taxAmount: 195000,
        grandTotal: 2145000,
        sentAt: '2026-12-16T10:00:00+07:00',
        partsItems: [{ partNumber: 'BRK-01', partName: 'Má phanh trước', quantity: 1, unitPrice: 1200000 }],
      };
    }
    assert.fail(`Unexpected intake request ${method ?? 'GET'} ${url}`);
  });

  await intake.signIn('advisor', 'dev-password');
  const [draftQuote] = await intake.getJobCardQuotations(cardId);
  assert.equal(draftQuote.totalInspectionFee, 250000);
  const sentQuote = await intake.sendJobCardQuotation(quoteId, cardId);
  assert.equal(sentQuotationUrl, `/services/quotations/${quoteId}/send`);
  assert.equal(sentQuote.status, 'SENT_TO_CUSTOMER');
  assert.equal(sentQuote.sentAt, '2026-12-16T10:00:00+07:00');
  assert.equal(sentQuote.totalInspectionFee, 250000);
});

test('Workshop technician maps enriched BE-16-06 task list fields, skips redundant vehicle lookups, and preserves fields across PATCH', async () => {
  const localTechId = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
  const enrichedCardId = '11111111-1111-4111-8111-111111111201';
  const taskId = '22222222-2222-4222-8222-222222222201';
  const enrichedVin = 'RL4BZ3CDX00000036';
  const enrichedRow = {
    id: taskId,
    jobCardId: enrichedCardId,
    technicianId: localTechId,
    bayId: 4,
    bayNumber: 'BAY-04',
    taskName: 'Bảo dưỡng phanh 20.000 km',
    operationCode: 'PM-20K',
    standardLaborHours: 1.5,
    hourlyRate: 350000,
    status: 'DISPATCHED',
    vehicleModel: 'Toyota Corolla Cross 1.8HEV',
    licensePlate: '51A-888.99',
    vin: enrichedVin,
    jobCardNumber: 'JC-2026-0888',
    customerName: 'Nguyễn Minh Quân',
  };
  let vehicleLookups = 0;
  const { workshopTechnicianService: tech } = loadServiceModule('workshopTechnicianService', ({ method, url }) => {
    if (url === '/services/job-cards/technician-tasks') return [enrichedRow];
    if (url === `/services/job-cards/${enrichedCardId}`) {
      return { id: enrichedCardId, jobCardNumber: 'JC-2026-0888', vin: enrichedVin, status: 'IN_PROGRESS', intakeOdometer: 20150, fuelLevel: 'THREE_QUARTERS', intakePhotos: [] };
    }
    if (url.startsWith('/services/vehicles/')) {
      vehicleLookups += 1;
      return { vin: enrichedVin, licensePlate: 'SHOULD-NOT-CALL' };
    }
    if (method === 'PATCH' && url === `/services/job-cards/${enrichedCardId}/tasks/${taskId}/status`) {
      // PATCH response intentionally omits enriched fields (raw JobTask payload)
      return { id: taskId, jobCardId: enrichedCardId, technicianId: localTechId, taskName: enrichedRow.taskName, standardLaborHours: 1.5, hourlyRate: 350000, status: 'IN_PROGRESS', startedAt: '2026-12-17T09:15:00' };
    }
    if (method === 'PATCH' && url === `/services/job-cards/${enrichedCardId}/tasks/${taskId}`) {
      return { id: taskId, jobCardId: enrichedCardId, technicianId: localTechId, taskName: enrichedRow.taskName, standardLaborHours: 1.5, hourlyRate: 350000, status: 'IN_PROGRESS', notes: 'Đã vệ sinh cụm phanh' };
    }
    assert.fail(`Unexpected request ${method ?? 'GET'} ${url}`);
  }, { technicianId: localTechId });

  await tech.signIn('technician', 'tech-test-password');
  const [summary] = await tech.getTechnicianTasks();
  assert.equal(summary.vehicle_model, 'Toyota Corolla Cross 1.8HEV');
  assert.equal(summary.license_plate, '51A-888.99');
  assert.equal(summary.vin, enrichedVin);
  assert.equal(summary.job_card_number, 'JC-2026-0888');
  assert.equal(summary.customer_name, 'Nguyễn Minh Quân');

  const [detailed] = await tech.getTaskDetails([summary]);
  assert.equal(vehicleLookups, 0);
  assert.equal(detailed.license_plate, '51A-888.99');
  assert.equal(detailed.vehicle_model, 'Toyota Corolla Cross 1.8HEV');
  assert.equal(detailed.customer_name, 'Nguyễn Minh Quân');
  assert.equal(detailed.mileage_at_intake, 20150);

  const started = await tech.updateTaskStatus(detailed, 'IN_PROGRESS');
  assert.equal(started.license_plate, '51A-888.99');
  assert.equal(started.vehicle_model, 'Toyota Corolla Cross 1.8HEV');
  assert.equal(started.job_card_number, 'JC-2026-0888');
  assert.equal(started.customer_name, 'Nguyễn Minh Quân');
  assert.equal(started.bay_number, 'BAY-04');

  const noted = await tech.updateTaskNotes(started, 'Đã vệ sinh cụm phanh');
  assert.equal(noted.notes, 'Đã vệ sinh cụm phanh');
  assert.equal(noted.license_plate, '51A-888.99');
  assert.equal(noted.vehicle_model, 'Toyota Corolla Cross 1.8HEV');
  assert.equal(noted.bay_number, 'BAY-04');
});

test('Workshop surfaces Vietnamese message for PR #200 JOB_TASK_ASSIGNMENT_REQUIRED conflict', async () => {
  const localTechId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const taskId = '22222222-2222-4222-8222-222222222209';
  const { workshopTechnicianService: tech } = loadServiceModule('workshopTechnicianService', ({ method, url }) => {
    if (url === '/services/job-cards/technician-tasks') {
      return [{
        id: taskId,
        jobCardId: cardId,
        technicianId: localTechId,
        bayId: null,
        taskName: 'Thay lọc gió điều hoà',
        operationCode: 'CABIN_AIR_FILTER_REPLACEMENT',
        standardLaborHours: 0.3,
        hourlyRate: 350000,
        status: 'DISPATCHED',
      }];
    }
    if (method === 'PATCH' && url === `/services/job-cards/${cardId}/tasks/${taskId}/status`) {
      const error = new Error('Conflict');
      error.isAxiosError = true;
      error.response = { status: 409, data: { code: 'JOB_TASK_ASSIGNMENT_REQUIRED' } };
      throw error;
    }
    assert.fail(`Unexpected request ${method ?? 'GET'} ${url}`);
  }, { technicianId: localTechId });

  await tech.signIn('technician', 'tech-test-password');
  const [unassignedBayTask] = await tech.getTechnicianTasks();
  assert.equal(unassignedBayTask.bay_id, null);
  await assert.rejects(
    tech.updateTaskStatus(unassignedBayTask, 'IN_PROGRESS'),
    /phân công đủ kỹ thuật viên và khoang xưởng/i,
  );
});

test('Workshop maps PR #213 QUOTATION_NOT_APPROVED, preserves server minOdometer, parses taxRate, and reads warranty + service history', async () => {
  const receptionId = '77777777-7777-4777-8777-777777777099';
  const quoteId = '99999999-9999-4999-8999-999999999088';
  const localTechId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const taskId = '22222222-2222-4222-8222-222222222219';

  const { workshopTechnicianService: tech } = loadServiceModule('workshopTechnicianService', ({ method, url }) => {
    if (url === '/services/job-cards/technician-tasks') {
      return [{
        id: taskId,
        jobCardId: cardId,
        technicianId: localTechId,
        bayId: 4,
        taskName: 'Thay má phanh trước',
        standardLaborHours: 1.0,
        hourlyRate: 350000,
        status: 'DISPATCHED',
      }];
    }
    if (method === 'PATCH' && url === `/services/job-cards/${cardId}/tasks/${taskId}/status`) {
      const err = new Error('Conflict');
      err.isAxiosError = true;
      err.response = { status: 409, data: { code: 'QUOTATION_NOT_APPROVED' } };
      throw err;
    }
    assert.fail(`Unexpected tech request ${method ?? 'GET'} ${url}`);
  }, { technicianId: localTechId });

  await tech.signIn('technician', 'tech-test-password');
  const [task] = await tech.getTechnicianTasks();
  await assert.rejects(
    tech.updateTaskStatus(task, 'IN_PROGRESS'),
    /báo giá được khách hàng phê duyệt/i,
  );

  let odoAttempt = 0;
  const service = loadService(({ method, url }) => {
    if (url === '/services/service-bays') return [];
    if (method === 'POST' && url === `/services/receptions/${receptionId}/received`) {
      odoAttempt += 1;
      const err = new Error('Bad Request');
      err.isAxiosError = true;
      err.response = odoAttempt === 1
        ? {
            status: 400,
            data: {
              code: 'INVALID_RECEPTION_ODOMETER',
              message: 'Số km tiếp nhận (10000 km) không được nhỏ hơn số km tối thiểu hợp lệ 15000 km.',
            },
          }
        : { status: 400, data: { code: 'INVALID_RECEPTION_ODOMETER' } };
      throw err;
    }
    if (url === `/services/job-cards/${cardId}/quotations`) {
      return [{
        id: quoteId,
        jobCardId: cardId,
        status: 'DRAFT',
        quotationVersion: 1,
        current: true,
        totalLaborCost: 350000,
        totalPartsCost: 0,
        totalInspectionFee: 200000,
        taxRate: 0.08,
        taxAmount: 44000,
        grandTotal: 594000,
        partsItems: '[]',
      }];
    }
    if (url === `/services/vehicles/${vin}/warranty-policy`) {
      return {
        eligible: true,
        endDate: '2029-12-31',
        kmLimit: 100000,
        currentMileage: 15000,
        kmRemaining: 85000,
        reason: 'Còn bảo hành chính hãng 3 năm / 100.000 km.',
      };
    }
    if (url === `/services/vehicles/${vin}/service-history`) {
      return [{
        jobCardId: cardId,
        jobCardNumber: 'JC-HIST-001',
        status: 'COMPLETED',
        completedAt: '2026-11-20T10:00:00+07:00',
        totalAmount: 1529000,
        services: ['Bảo dưỡng định kỳ 10.000 km'],
        intakeOdometer: 10200,
        serviceType: 'PERIODIC_MAINTENANCE',
        dealerName: 'Mekong Auto 3S',
      }];
    }
    assert.fail(`Unexpected request ${method ?? 'GET'} ${url}`);
  });

  await service.signIn('advisor', 'dev-password');
  await assert.rejects(
    service.finalizeReception(receptionId, {
      handedOverBy: 'Nguyễn Văn A', odometerAtReception: 10000, fuelLevel: 'HALF',
      exteriorChecklist: ['Cản trước'], customerAcknowledged: true,
    }),
    /15000 km/,
  );
  await assert.rejects(
    service.finalizeReception(receptionId, {
      handedOverBy: 'Nguyễn Văn A', odometerAtReception: 10000, fuelLevel: 'HALF',
      exteriorChecklist: ['Cản trước'], customerAcknowledged: true,
    }),
    /số km hiện tại của xe/i,
  );

  const [quote] = await service.getJobCardQuotations(cardId);
  assert.equal(quote.taxRate, 0.08);
  assert.equal(quote.totalInspectionFee, 200000);

  const warranty = await service.getWarrantyPolicy(vin);
  assert.equal(warranty?.eligible, true);
  assert.equal(warranty?.kmRemaining, 85000);
  assert.equal(warranty?.endDate, '2029-12-31');

  const history = await service.getVehicleServiceHistory(vin);
  assert.equal(history.length, 1);
  assert.equal(history[0].jobCardNumber, 'JC-HIST-001');
  assert.equal(history[0].serviceType, 'PERIODIC_MAINTENANCE');
  assert.deepEqual(Array.from(history[0].services), ['Bảo dưỡng định kỳ 10.000 km']);
});

test('searchCustomers queries Workshop customer directory by phone or name and filters valid UUIDs', async () => {
  const seen = [];
  const validCustomerId = '11111111-1111-4111-8111-111111111201';
  const service = loadService((config) => {
    if (config.url === '/services/service-bays') return [];
    seen.push({ url: config.url, params: config.params });
    if (config.url === '/services/customers') {
      return {
        data: [
          { customerId: validCustomerId, fullName: 'Nguyễn Minh Quân', phone: '0909123456', email: 'quan@example.com', hasPortalAccount: true },
          { customerId: 'not-a-uuid', fullName: 'Invalid Row', phone: '0900000000' },
        ],
        meta: { total: 2, page: 1, size: 10 },
      };
    }
    assert.fail(`Unexpected request ${config.url}`);
  });

  await service.signIn('advisor', 'dev-password');
  const byPhone = await service.searchCustomers('0909 123 456');
  assert.equal(byPhone.length, 1);
  assert.equal(byPhone[0].customerId, validCustomerId);
  assert.equal(byPhone[0].fullName, 'Nguyễn Minh Quân');
  assert.equal(seen[0].params.phone, '0909123456');
  assert.equal(seen[0].params.name, undefined);

  const byName = await service.searchCustomers('Minh Quân');
  assert.equal(byName.length, 1);
  assert.equal(seen[1].params.name, 'Minh Quân');
  assert.equal(seen[1].params.phone, undefined);
});

test('getVehicleLifecycle reads PR #223/225 360° lifecycle payload, forwards date filters, and returns null on 404', async () => {
  const seen = [];
  let mode = 'ok';
  const service = loadService((config) => {
    if (config.url === '/services/service-bays') return [];
    seen.push({ url: config.url, params: config.params });
    if (config.url === `/services/vehicles/${vin}/lifecycle`) {
      if (mode === 'not-found') {
        const err = new Error('Not Found');
        err.isAxiosError = true;
        err.response = { status: 404, data: { code: 'VEHICLE_NOT_FOUND' } };
        throw err;
      }
      return {
        generatedAt: '2026-12-24T17:00:00+07:00',
        fromDate: '2026-01-01T00:00:00+07:00',
        toDate: '2026-12-31T23:59:59+07:00',
        sortOrder: 'DESC',
        totalEvents: 2,
        vehicle: {
          vin,
          deliveredAt: '2026-02-15',
        },
        events: [
          {
            eventType: 'JOB_CARD',
            occurredAt: '2026-11-10T10:30:00+07:00',
            referenceId: cardId,
            referenceCode: 'JC-2026-0199',
            status: 'COMPLETED',
            title: 'Lệnh sửa chữa JC-2026-0199',
            summary: 'Loại: PERIODIC_MAINTENANCE · Thanh toán: CUSTOMER · Trạng thái: COMPLETED',
            metadata: { serviceType: 'PERIODIC_MAINTENANCE', billingMode: 'CUSTOMER', intakeOdometer: 15000, approvedQuotationTotal: 1529000 },
            details: { bay: 'BAY-03', bayName: 'Khoang BAY-03', qcResult: 'PASSED', technicianNames: ['KTV Nguyễn Minh Quân'] },
          },
          {
            eventType: 'SALES_DELIVERY_SYNC',
            occurredAt: '2026-02-15T09:00:00+07:00',
            referenceId: vin,
            referenceCode: vin,
            status: 'DELIVERED',
            title: 'Bàn giao xe mới (hồ sơ gốc)',
            summary: 'Xe được ghi nhận ngày bàn giao 2026-02-15',
            metadata: {},
            details: {},
          },
        ],
      };
    }
    assert.fail(`Unexpected request ${config.url}`);
  });

  await service.signIn('advisor', 'dev-password');
  const lifecycle = await service.getVehicleLifecycle(vin.toLowerCase(), {
    fromDate: '2026-01-01',
    toDate: '2026-12-31',
  });
  assert.ok(lifecycle);
  assert.equal(lifecycle.totalEvents, 2);
  assert.equal(lifecycle.deliveredAt, '2026-02-15');
  assert.equal(lifecycle.events.length, 2);
  assert.equal(lifecycle.events[0].eventType, 'JOB_CARD');
  assert.equal(lifecycle.events[0].referenceId, cardId);
  assert.equal(lifecycle.events[0].details.bayName, 'Khoang BAY-03');
  assert.equal(seen[0].params.fromDate, '2026-01-01');
  assert.equal(seen[0].params.toDate, '2026-12-31');

  mode = 'not-found';
  assert.equal(await service.getVehicleLifecycle(vin), null);
  assert.equal(await service.getVehicleLifecycle('SHORTVIN'), null);
});

test('aligns PR #241/#247 WAITING_PARTS, INSPECTION_COMPLETED terminal guard, technician notes guard, and new error codes', async () => {
  const {
    cardStatusLabel,
    isOpenJobCardStatus,
    canTechnicianEditTaskNotes,
    getTechnicianTaskBlockReason,
    lifecycleEventStatusLabel,
  } = loadWorkshopModule('../utils/workshopDisplay', {});

  // WAITING_PARTS label & lifecycle mapping
  assert.equal(cardStatusLabel('WAITING_PARTS'), 'Chờ phụ tùng');
  assert.equal(lifecycleEventStatusLabel('JOB_CARD', 'WAITING_PARTS'), 'Chờ phụ tùng');

  // PR #247 BLK-D1/D2: INSPECTION_COMPLETED is terminal so Advisor can open a new Job Card from a new Reception
  assert.equal(isOpenJobCardStatus('INSPECTION_COMPLETED'), false);
  assert.equal(isOpenJobCardStatus('COMPLETED'), false);
  assert.equal(isOpenJobCardStatus('CLOSED'), false);
  assert.equal(isOpenJobCardStatus('CANCELLED'), false);
  assert.equal(isOpenJobCardStatus('WAITING_PARTS'), true);
  assert.equal(isOpenJobCardStatus('IN_PROGRESS'), true);

  // PR #241/JobTaskService: Technician may still edit notes when Job Card is WAITING_PARTS, but not on FINISHED/CANCELLED/QUOTED/INSPECTION_COMPLETED
  assert.equal(canTechnicianEditTaskNotes({ status: 'IN_PROGRESS', job_card_status: 'WAITING_PARTS' }), true);
  assert.equal(canTechnicianEditTaskNotes({ status: 'DISPATCHED', job_card_status: 'INSPECTING' }), true);
  assert.equal(canTechnicianEditTaskNotes({ status: 'IN_PROGRESS', job_card_status: 'QUOTED' }), false);
  assert.equal(canTechnicianEditTaskNotes({ status: 'IN_PROGRESS', job_card_status: 'INSPECTION_COMPLETED' }), false);
  assert.equal(canTechnicianEditTaskNotes({ status: 'FINISHED', job_card_status: 'IN_PROGRESS' }), false);
  assert.equal(canTechnicianEditTaskNotes({ status: 'CANCELLED', job_card_status: 'IN_PROGRESS' }), false);

  // Technician execution guard: WAITING_PARTS is not globally blocked; INSPECTION_COMPLETED is locked
  assert.equal(
    getTechnicianTaskBlockReason({ status: 'DISPATCHED', job_card_status: 'WAITING_PARTS', bay_id: 3 }),
    null,
  );
  assert.match(
    getTechnicianTaskBlockReason({ status: 'DISPATCHED', job_card_status: 'INSPECTION_COMPLETED', bay_id: 3 }) ?? '',
    /Hoàn tất kiểm tra/i,
  );

  // PR #241 / PR #247 error codes mapped cleanly in Vietnamese
  const errorCodes = [
    ['DISPATCH_REQUIRED', /phân công kỹ thuật viên và khoang/i],
    ['PRIOR_QUOTATION_PARTS_ALREADY_ISSUED', /phụ tùng xuất kho/i],
    ['JOB_TASK_PARTS_ALREADY_ISSUED', /hủy hạng mục đã xuất kho/i],
    ['JOB_TASK_HAS_ACTIVE_BACKORDER', /backorder/i],
    ['BACKORDER_IN_TRANSIT', /đang vận chuyển/i],
    ['BACKORDER_CANCEL_BLOCKED', /backorder/i],
  ];
  for (const [code, pattern] of errorCodes) {
    const svc = loadService(({ url }) => {
      if (url === '/services/service-bays') return [];
      const err = new Error('Conflict');
      err.isAxiosError = true;
      err.response = { status: 409, data: { code } };
      throw err;
    });
    await svc.signIn('advisor', 'dev-password');
    await assert.rejects(svc.getJobCard(cardId), { status: 409, code, message: pattern });
  }
});

test('Gói 1: Identity technician with distinct personnel_id, WS URL override, 401 refresh retry, 503 STORAGE_UNAVAILABLE, appointment status sync, and vehicle modelCode', async () => {
  // 1. Admin-created technician where workshop_personnel.personnel_id != identity user.id
  const identityUserId = '11111111-1111-4111-8111-111111111199';
  const personnelId = '22222222-2222-4222-8222-222222222288';
  const taskId = '33333333-3333-4333-8333-333333333377';
  let currentJwt = 'jwt-old';
  let refreshCalls = 0;
  const adminCreatedTask = {
    id: taskId,
    jobCardId: cardId,
    technicianId: personnelId,
    bayId: 4,
    bayNumber: 'BAY-04',
    taskName: 'Bảo dưỡng 20.000 km',
    standardLaborHours: 1.5,
    hourlyRate: 400000,
    status: 'DISPATCHED',
  };
  let taskFetchAttempts = 0;
  const identity = {
    USE_IDENTITY_WORKSHOP: true,
    API_BASE_URL: 'https://gateway.test/api/v1',
    requireSecureStaffUrl: (url) => url,
    identitySession: {
      userId: (role) => (role === 'TECHNICIAN' ? identityUserId : undefined),
      accessToken: async () => currentJwt,
      refreshAccessToken: async () => {
        refreshCalls += 1;
        currentJwt = 'jwt-refreshed';
        return currentJwt;
      },
      rejectAccessToken: () => assert.fail('Should refresh once instead of immediately rejecting'),
      signOut: async () => {},
    },
  };
  const { workshopTechnicianService: techSvc } = loadServiceModule('workshopTechnicianService', (config) => {
    if (config.url === '/services/job-cards/technician-tasks') {
      taskFetchAttempts += 1;
      if (taskFetchAttempts === 1) {
        const err = new Error('Unauthorized');
        err.isAxiosError = true;
        err.response = { status: 401, data: { message: 'Key rotated' } };
        throw err;
      }
      assert.equal(config.headers.Authorization, 'Bearer jwt-refreshed');
      return [adminCreatedTask];
    }
    if (config.method === 'PATCH' && config.url.endsWith('/status')) {
      return { ...adminCreatedTask, status: 'IN_PROGRESS', startedAt: '2027-01-02T09:00:00' };
    }
    if (config.method === 'PATCH' && config.url.endsWith(`/tasks/${taskId}`)) {
      return { ...adminCreatedTask, status: 'IN_PROGRESS', notes: 'Đã kiểm tra xong' };
    }
    assert.fail(`Unexpected request: ${config.method} ${config.url}`);
  }, { dev: false, baseURL: '', technicianId: '', identity });

  const tasks = await techSvc.getTechnicianTasks();
  assert.equal(refreshCalls, 1);
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].technician_id, personnelId);

  const started = await techSvc.updateTaskStatus(tasks[0], 'IN_PROGRESS');
  assert.equal(started.status, 'IN_PROGRESS');
  const noted = await techSvc.updateTaskNotes(started, 'Đã kiểm tra xong');
  assert.equal(noted.notes, 'Đã kiểm tra xong');

  // 2. PR #268/269 error codes: 503 STORAGE_UNAVAILABLE, 403 VEHICLE_OWNER_MISMATCH, 409 INSPECTION_RESULT_REQUIRED, 400 English 5 MB message
  const mappedErrors = [
    [503, { code: 'STORAGE_UNAVAILABLE', message: 'MinIO down' }, /lưu trữ ảnh/i],
    [403, { code: 'VEHICLE_OWNER_MISMATCH', message: 'Wrong owner' }, /khách hàng khác/i],
    [409, { code: 'INSPECTION_RESULT_REQUIRED' }, /kết quả kiểm tra/i],
    [400, { code: 'INVALID_REQUEST', message: 'Image must be non-empty and no larger than 5 MB' }, /5 MB/i],
  ];
  for (const [status, data, pattern] of mappedErrors) {
    const svc = loadService(({ url }) => {
      if (url === '/services/service-bays') return [];
      const err = new Error('Error');
      err.isAxiosError = true;
      err.response = { status, data };
      throw err;
    });
    await svc.signIn('advisor', 'dev-password');
    await assert.rejects(svc.getJobCard(cardId), { status, message: pattern });
  }

  // 3. createVehicle sends customerName, customerPhone, and inferred Toyota modelCode
  let createdPayload = null;
  const vehicleSvc = loadService(({ url, method, data }) => {
    if (url === '/services/service-bays') return [];
    if (method === 'POST' && url === '/services/customer-vehicles') {
      createdPayload = data;
      return { ...data, vin };
    }
    assert.fail(`Unexpected request: ${method} ${url}`);
  });
  await vehicleSvc.signIn('advisor', 'dev-password');
  await vehicleSvc.createVehicle({
    vin,
    customerId,
    customerName: 'Nguyễn Văn A',
    customerPhone: '0909123456',
    licensePlate: '51K-999.99',
    brand: 'Toyota',
    model: 'Corolla Cross 1.8HEV',
    productionYear: 2026,
    currentMileage: 5000,
  });
  assert.equal(createdPayload.customerName, 'Nguyễn Văn A');
  assert.equal(createdPayload.customerPhone, '0909123456');
  assert.equal(createdPayload.modelCode, 'COROLLA-CROSS');

  // 4. Appointment intake notifies intermediate transitions (CONFIRMED -> ARRIVED) so retries do not re-call /confirm
  const aptId = '44444444-4444-4444-8444-444444444466';
  const calls = [];
  const statusesReported = [];
  let fromAptCalls = 0;
  const aptSvc = loadService(({ url, method }) => {
    if (url === '/services/service-bays') return [];
    calls.push(`${method || 'GET'} ${url}`);
    if (url.endsWith('/confirm')) return { id: aptId, status: 'CONFIRMED' };
    if (url.endsWith('/arrived')) return { id: aptId, status: 'ARRIVED' };
    if (url.endsWith(`/from-appointment/${aptId}`)) {
      fromAptCalls += 1;
      if (fromAptCalls === 1) {
        const err = new Error('Bad ODO');
        err.isAxiosError = true;
        err.response = { status: 400, data: { code: 'JOB_CARD_ODOMETER_INVALID' } };
        throw err;
      }
      return { ...card, id: cardId, jobCardNumber: 'JC-RETRY-1', vin, customerId, status: 'INTAKE', intakePhotos: [] };
    }
    if (url.endsWith('/intake-photos')) {
      return { ...card, id: cardId, jobCardNumber: 'JC-RETRY-1', vin, customerId, status: 'INTAKE', intakePhotos: ['http://10.0.2.2:9000/a.jpg'] };
    }
    assert.fail(`Unexpected request: ${method} ${url}`);
  });
  await aptSvc.signIn('advisor', 'dev-password');
  let aptStatus = 'PENDING_CONFIRMATION';
  const photo = { uri: 'file:///front.jpg', mimeType: 'image/jpeg' };
  await assert.rejects(
    aptSvc.saveReception(
      {
        jobCardNumber: 'JC-RETRY-1',
        appointmentId: aptId,
        appointmentStatus: aptStatus,
        onAppointmentStatusChange: (next) => {
          aptStatus = next;
          statusesReported.push(next);
        },
        vin,
        customerId,
        odometer: 10000,
        fuelLevel: 'HALF',
        milestone: 20000,
        zones: [],
        symptoms: 'Bảo dưỡng',
      },
      [photo],
      null,
      () => {},
    ),
    /ODO/i,
  );
  assert.deepEqual(statusesReported, ['CONFIRMED', 'ARRIVED']);
  assert.equal(aptStatus, 'ARRIVED');

  // Retry now uses updated aptStatus === 'ARRIVED' -> skips /confirm and /arrived completely
  const saved = await aptSvc.saveReception(
    {
      jobCardNumber: 'JC-RETRY-1',
      appointmentId: aptId,
      appointmentStatus: aptStatus,
      vin,
      customerId,
      odometer: 20000,
      fuelLevel: 'HALF',
      milestone: 20000,
      zones: [],
      symptoms: 'Bảo dưỡng',
    },
    [photo],
    null,
    () => {},
  );
  assert.equal(saved.id, cardId);
  assert.equal(calls.filter((c) => c.includes('/confirm')).length, 1);
  assert.equal(calls.filter((c) => c.includes('/arrived')).length, 1);
});
