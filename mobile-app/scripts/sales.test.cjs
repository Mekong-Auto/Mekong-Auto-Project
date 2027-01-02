const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');
const axios = require('axios');

function loadAxiosModule(adapter, env = {}, { platform = 'web', secureStore = {} } = {}) {
  const filename = join(__dirname, '../src/services/axiosClient.ts');
  const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports,
    process: { env },
    URL,
    __DEV__: true,
    setTimeout: (callback) => callback(),
    require: (name) => {
      if (name === 'react-native') return { Platform: { OS: platform } };
      if (name === 'expo-secure-store') return secureStore;
      assert.equal(name, 'axios');
      return { create: (config) => axios.create({ ...config, adapter }), isAxiosError: axios.isAxiosError };
    },
  }, { filename });
  return exports;
}

class MockApiRequestError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function loadSalesModule({
  mock = false,
  get = () => assert.fail('Unexpected GET'),
  post = () => assert.fail('Unexpected POST'),
  patch = () => assert.fail('Unexpected PATCH'),
  storage = new Map(),
  platform = 'web',
  fileSystem = {},
  baseUrl = '',
  formData = FormData,
  client,
} = {}) {
  const axiosClient = client ?? { get, post, patch };
  function load(relativePath) {
    const filename = join(__dirname, '../src', relativePath);
    const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    });
    const exports = {};
    runInNewContext(outputText, {
      exports,
      URL,
      ArrayBuffer,
      Uint8Array,
      btoa,
      Blob,
      FormData: formData,
      localStorage: {
        get length() { return storage.size; },
        key: (index) => [...storage.keys()][index] ?? null,
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
      },
      setTimeout: (callback) => callback(),
      require: (name) => {
        if (name === '../utils/salesAppointment') return load('utils/salesAppointment.ts');
        if (name === './salesDemoHistory') return load('services/salesDemoHistory.ts');
        if (name === 'react-native') return { Platform: { OS: platform } };
        if (name === 'expo-file-system') return fileSystem;
        assert.equal(name, './axiosClient');
        return {
          ApiRequestError: MockApiRequestError,
          axiosClient,
          USE_MOCK_API: mock,
          resolveServiceUrl: (_, path) => baseUrl + path,
        };
      },
    }, { filename });
    return exports;
  }
  return load('services/salesService.ts');
}

function loadSales(options = {}) {
  return loadSalesModule(options).salesService;
}

const leadId = '11111111-1111-1111-1111-111111111111';
const staffId = '22222222-2222-2222-2222-222222222222';
const customerId = '33333333-3333-3333-3333-333333333333';
const vin = 'RL4BZ3CDX00000001';
const appointmentDraft = {
  lead_id: leadId, customer_id: customerId, sales_staff_id: staffId,
  vehicle_inventory_id: vin, appointment_date: '29/02/2096 - 09:30',
  license_image_url: 'https://sales.example.test/private/license.jpg',
};
const licenseId = '55555555-5555-5555-5555-555555555555';
const salesBaseUrl = 'https://sales.example.test/api/v1';
const licenseRoute = '/sales/test-drives/license-images';
const licenseUrl = salesBaseUrl + licenseRoute + '/' + leadId + '/' + licenseId;
const uploadedLicense = { imageId: licenseId, licenseImageUrl: licenseUrl, contentType: 'image/png', sizeBytes: 8 };
const quoteDraft = {
  lead_id: leadId, variant_id: 12, sales_staff_id: staffId,
  base_price: 800000000, discount_amount: 25000000, registration_fee_estimated: 80000000,
  insurance_estimated: 12000000, total_amount: 867000000,
  requires_manager_approval: true, approval_status: 'PENDING',
};

test('signs in through Identity with the selected staff role, refreshes once and revokes on logout', async () => {
  const env = { EXPO_PUBLIC_API_BASE_URL: 'https://gateway.example.test/api/v1' };
  const calls = [];
  const tokens = (accessToken, refreshToken, expiresIn) => ({
    data: { accessToken, refreshToken, expiresIn, tokenType: 'Bearer', user: { id: staffId, roles: ['CAR_SALES_STAFF'] } },
  });
  const { axiosClient, identitySession } = loadAxiosModule(async (config) => {
    const body = config.data && JSON.parse(config.data);
    calls.push(config.url);
    let data;
    if (config.url.endsWith('/login')) {
      assert.equal(config.url, env.EXPO_PUBLIC_API_BASE_URL + '/auth/internal/login');
      assert.deepEqual(body, { identifier: 'Sales.Staff', password: 'test password ', rememberMe: false });
      data = tokens('access-one', 'refresh-one', 2);
    } else if (config.url.endsWith('/refresh')) {
      assert.deepEqual(body, { refreshToken: 'refresh-one' });
      data = tokens('access-two', 'refresh-two', 3600);
    } else if (config.url.endsWith('/logout')) {
      assert.deepEqual(body, { refreshToken: 'refresh-two' });
      assert.equal(config.headers.Authorization, 'Bearer access-two');
    } else {
      assert.equal(config.headers.Authorization, 'Bearer access-two');
    }
    return { config, status: 200, data };
  }, env);
  assert.equal(await identitySession.signIn(' Sales.Staff ', 'test password ', ['CAR_SALES_STAFF']), 'CAR_SALES_STAFF');
  assert.equal(identitySession.userId('CAR_SALES_STAFF'), staffId);
  await Promise.all([axiosClient.get('/sales/leads'), axiosClient.get('/sales/customers')]);
  assert.equal(calls.filter((url) => url.endsWith('/refresh')).length, 1);
  await identitySession.signOut();
  assert.equal(identitySession.userId('CAR_SALES_STAFF'), undefined);
  assert.ok(calls.at(-1).endsWith('/logout'));
});

test('rejects a mismatched Identity role or insecure Identity URL without opening a session', async () => {
  const { identitySession } = loadAxiosModule(async (config) => {
    assert.ok(config.url.endsWith('/login') || config.url.endsWith('/logout'));
    return { config, status: 200, data: { data: {
      accessToken: 'access', refreshToken: 'refresh', expiresIn: 3600, tokenType: 'Bearer',
      user: { id: staffId, roles: ['TECHNICIAN'] },
    } } };
  });
  await assert.rejects(identitySession.signIn('tech', 'test', ['CAR_SALES_STAFF']), /vai trò/);
  assert.equal(identitySession.userId('TECHNICIAN'), undefined);
  const insecure = loadAxiosModule(() => assert.fail('Credentials left the device'), {
    EXPO_PUBLIC_IDENTITY_SERVICE_URL: 'http://192.168.1.3:8080/api/v1',
  });
  await assert.rejects(insecure.identitySession.signIn('sales', 'test', ['CAR_SALES_STAFF']), /HTTPS/);
});

test('auto-enables Identity Bearer JWT for Workshop in live mode without requiring a separate flag (ENV-MOB-01)', async () => {
  assert.equal(loadAxiosModule(async () => ({}), { EXPO_PUBLIC_USE_MOCK_API: 'false' }).USE_IDENTITY_WORKSHOP, true);
  assert.equal(loadAxiosModule(async () => ({}), { EXPO_PUBLIC_USE_MOCK_API: 'false', EXPO_PUBLIC_USE_IDENTITY_WORKSHOP: '' }).USE_IDENTITY_WORKSHOP, true);
  assert.equal(loadAxiosModule(async () => ({}), { EXPO_PUBLIC_USE_MOCK_API: 'false', EXPO_PUBLIC_USE_IDENTITY_WORKSHOP: 'false' }).USE_IDENTITY_WORKSHOP, false);
  assert.equal(loadAxiosModule(async () => ({}), { EXPO_PUBLIC_USE_MOCK_API: 'true' }).USE_IDENTITY_WORKSHOP, false);
  assert.equal(loadAxiosModule(async () => ({}), { EXPO_PUBLIC_USE_MOCK_API: 'true', EXPO_PUBLIC_USE_IDENTITY_WORKSHOP: 'true' }).USE_IDENTITY_WORKSHOP, true);

  const { identitySession } = loadAxiosModule(async (config) => ({
    config, status: 200,
    data: { data: {
      accessToken: 'jwt-advisor', refreshToken: 'refresh-advisor', expiresIn: 3600, tokenType: 'Bearer',
      user: { id: staffId, roles: ['ROLE_SERVICE_ADVISOR'] },
    } },
  }), { EXPO_PUBLIC_USE_MOCK_API: 'false', EXPO_PUBLIC_API_BASE_URL: 'https://api.mekongauto3s.id.vn/api/v1' });

  assert.equal(await identitySession.signIn('service.advisor', 'MekongAuto@2026', ['SERVICE_ADVISOR']), 'SERVICE_ADVISOR');
  assert.equal(await identitySession.accessToken('SERVICE_ADVISOR'), 'jwt-advisor');
});

test('lists active promotions and uses the amounts and snapshot returned by Sales on a draft', async () => {
  const quoteId = '44444444-4444-4444-4444-444444444444';
  const promotion = { id: licenseId, promotionCode: 'DEC-01', promotionName: 'Ưu đãi tháng 12',
    discountType: 'AMOUNT', discountValue: 30000000 };
  const draft = {
    id: quoteId, quotationCode: 'QT-01', leadId, variantId: 12, salesStaffId: staffId,
    basePrice: 800000000, discountAmount: 0, totalAmount: 800000000, approvalStatus: 'DRAFT',
  };
  const sales = loadSales({
    get: async (url, { params }) => {
      assert.equal(url, '/sales/promotions');
      assert.deepEqual({ ...params }, { activeOnly: true, page: 2, pageSize: 20 });
      return { data: { data: [promotion], meta: { page: 2, totalPages: 3 } } };
    },
    post: async (url, payload) => {
      if (url.endsWith('/apply-promotion')) {
        assert.equal(url, `/sales/quotations/${quoteId}/apply-promotion`);
        assert.deepEqual({ ...payload }, { promotionId: licenseId });
        return { data: { data: { ...draft, discountAmount: 30000000, totalAmount: 770000000,
          promotionId: licenseId, promotionCodeSnapshot: 'DEC-01' } } };
      }
      assert.equal(url, `/sales/quotations/${quoteId}/remove-promotion`);
      assert.equal(payload, undefined);
      return { data: { data: draft } };
    },
  });
  const page = await sales.getActivePromotions(2);
  assert.equal(page.items[0].promotionCode, 'DEC-01');
  assert.equal(page.totalPages, 3);
  const applied = await sales.changeQuotationPromotion(quoteId, licenseId);
  assert.equal(applied.promotion_code, 'DEC-01');
  assert.equal(applied.total_amount, 770000000);
  assert.equal((await sales.changeQuotationPromotion(quoteId, null)).total_amount, 800000000);
});

test('reads customer pages and detail using Sales endpoints and keeps identity fields out of screen data', async () => {
  const fixture = {
    id: customerId, fullName: 'Nguyễn Văn Mẫu', phone: '0900000001',
    email: 'customer@example.test', identityNumber: 'fixture-id-number', address: 'fixture-address',
  };
  const controller = new AbortController();
  const sales = loadSales({ get: async (url, options) => {
    assert.equal(options.signal, controller.signal);
    if (url === '/sales/customers') {
      assert.deepEqual({ ...options.params }, { q: 'Nguyễn', page: 2, pageSize: 20, sort: 'fullName,asc' });
      return { data: { data: [fixture], meta: { page: 2, pageSize: 20, total: 21, totalPages: 2 } } };
    }
    assert.equal(url, '/sales/customers/' + customerId);
    return { data: { data: fixture } };
  } });
  const page = await sales.listCustomers(' Nguyễn ', 2, 'fullName,asc', controller.signal);
  const expected = { id: customerId, fullName: fixture.fullName, phone: fixture.phone, email: fixture.email };
  assert.deepEqual({ ...page.customers[0] }, expected);
  assert.equal(page.total, 21);
  assert.equal(page.totalPages, 2);
  assert.deepEqual({ ...await sales.getCustomer(customerId, controller.signal) }, expected);
});

test('searches demo customers by name or phone without calling the backend', async () => {
  const sales = loadSales({ mock: true });
  const page = await sales.listCustomers('le hoang', 1, 'fullName,asc');
  assert.equal(page.customers.length, 1);
  assert.equal(page.customers[0].fullName, 'Lê Hoàng Nam');
  assert.equal((await sales.listCustomers(page.customers[0].phone, 1, 'fullName,asc')).total, 1);
  assert.equal((await sales.listCustomers('không có hồ sơ này', 1, 'fullName,asc')).totalPages, 0);
  assert.equal((await sales.getCustomer(page.customers[0].id)).fullName, 'Lê Hoàng Nam');
});

test('keeps failed customer lookups separate from empty results and rejects a mismatched customer', async () => {
  const forbidden = new Error('403');
  const blocked = loadSales({ get: async () => { throw forbidden; } });
  await assert.rejects(blocked.listCustomers('', 1, 'createdAt,desc'), (error) => error === forbidden);
  const invalid = loadSales({ get: async (url) => ({
    data: { data: url.endsWith('/customers') ? [] : { id: leadId, fullName: 'Sai hồ sơ', phone: '0900000000' } },
  }) });
  await assert.rejects(invalid.listCustomers('', 1, 'createdAt,desc'), /không hợp lệ/i);
  await assert.rejects(invalid.getCustomer(customerId), /không hợp lệ/i);
});

test('the appointment calendar places leap day in the correct Monday-first grid', () => {
  const { salesCalendarDays, formatSalesCalendarDay } = require('../src/utils/salesAppointment.ts');
  const days = salesCalendarDays(2028, 1);
  assert.equal(days[0], null);
  assert.equal(days[1], 1);
  assert.equal(days[29], 29);
  assert.equal(days[30], null);
  assert.equal(days.length % 7, 0);
  assert.equal(formatSalesCalendarDay(new Date(Date.UTC(2028, 1, 29))), '29/02/2028');
});

test('rejects invalid calendar, past and outside-hours appointments in demo', async () => {
  const sales = loadSales({ mock: true });
  for (const date of ['31/02/2096 - 09:30', '27/02/2096 - 09:30abc', '28/02/2096 - 09:60']) {
    await assert.rejects(sales.createTestDrive({ ...appointmentDraft, appointment_date: date }), /ngày.*hợp lệ|định dạng/i);
  }
  await assert.rejects(sales.createTestDrive({ ...appointmentDraft, appointment_date: '28/02/2000 - 09:30' }), /tương lai/i);
  await assert.rejects(sales.createTestDrive({ ...appointmentDraft, appointment_date: '28/02/2096 - 18:00' }), /08:00/i);
});

test('maps test-drive requests and schedules using the time and ID returned by Sales', async () => {
  const sales = loadSales({ post: async (url, body) => {
    assert.equal(url, '/sales/test-drives');
    assert.deepEqual({ ...body }, {
      leadId, vin, appointmentDate: '2096-02-29T02:30:00.000Z',
      licenseImageUrl: appointmentDraft.license_image_url,
    });
    return { data: { data: {
      ...body, id: 'td-server', customerId, salesStaffId: staffId,
      appointmentDate: '2096-02-29T09:45:00+07:00', status: 'SCHEDULED',
    } } };
  } });
  const appointment = await sales.createTestDrive(appointmentDraft);
  assert.equal(appointment.appointment_id, 'td-server');
  assert.equal(appointment.appointment_date, '2096-02-29T09:45:00+07:00');
  assert.equal(appointment.customer_id, customerId);
  assert.equal(appointment.vehicle_inventory_id, vin);
  assert.equal(appointment.status, 'SCHEDULED');
  await assert.rejects(sales.createTestDrive({
    ...appointmentDraft, license_image_url: 'file:///license.jpg',
  }), /ảnh bằng lái.*tải lên/i);
});

test('booking in demo does not mark a lead as having completed the test drive', async () => {
  const sales = loadSales({ mock: true });
  const [lead] = await sales.getAssignedLeads();
  await sales.createTestDrive({
    ...appointmentDraft, lead_id: lead.lead_id, license_image_url: 'file:///demo.jpg',
  });
  assert.equal((await sales.getAssignedLeads())[0].lead_status, lead.lead_status);
  await assert.rejects(sales.createTestDrive({
    ...appointmentDraft, appointment_date: '29/02/2096 - 10:00', license_image_url: 'file:///demo.jpg',
  }), /đã có lịch/i);
});

test('uploads a binary file for the selected lead, and reuses its reference if booking must be retried', async () => {
  let uploads = 0;
  let bookings = 0;
  const image = { uri: 'blob:preview', file: new Blob(['test png'], { type: 'image/png' }) };
  const sales = loadSales({ baseUrl: salesBaseUrl, post: async (url, body, options) => {
    if (url.endsWith(licenseRoute)) {
      uploads++;
      assert.deepEqual({ ...options.params }, { leadId });
      assert.deepEqual([...body.keys()], ['file']);
      assert.equal(body.get('file').type, 'image/png');
      assert.equal(await body.get('file').text(), 'test png');
      return { data: { data: uploadedLicense } };
    }
    assert.equal(url, salesBaseUrl + '/sales/test-drives');
    assert.deepEqual({ ...body }, {
      leadId, vin, appointmentDate: '2096-02-29T02:30:00.000Z', licenseImageUrl: licenseUrl,
    });
    if (++bookings === 1) throw new Error('Sales chưa xác nhận lịch');
    return { data: { data: { ...body, id: 'confirmed', customerId, salesStaffId: staffId, status: 'SCHEDULED' } } };
  } });
  const { license_image_url: ignored, ...draft } = appointmentDraft;
  let savedUrl;
  const remember = (url) => { savedUrl = url; };
  await assert.rejects(sales.createTestDriveWithLicense({ ...draft, appointment_date: 'sai' }, image, undefined, remember), /ngày/i);
  assert.equal(uploads, 0);
  await assert.rejects(sales.createTestDriveWithLicense(draft, image, undefined, remember), /chưa xác nhận lịch/);
  assert.equal(savedUrl, licenseUrl);
  assert.equal((await sales.createTestDriveWithLicense(draft, image, savedUrl, remember)).appointment_id, 'confirmed');
  assert.equal(uploads, 1);
  assert.equal(bookings, 2);
});

test('validates selected file, HTTPS transport and booking ownership at the upload boundary', async () => {
  const sales = loadSales({ baseUrl: salesBaseUrl });
  await assert.rejects(sales.uploadTestDriveLicense(leadId, {
    uri: 'file:///license.heic', mimeType: 'image/heic',
  }), /JPEG hoặc PNG/);
  await assert.rejects(sales.uploadTestDriveLicense(leadId, {
    uri: 'file:///license.jpeg', fileSize: 5 * 1024 ** 2 + 1,
  }), /5 MiB/);
  const insecure = loadSales({ baseUrl: 'http://sales.example.test/api/v1' });
  await assert.rejects(insecure.uploadTestDriveLicense(leadId, {
    uri: 'file:///license.jpeg',
  }), /HTTPS/);
  const invalid = loadSales({ baseUrl: salesBaseUrl, post: async () => ({ data: { data: {
    ...uploadedLicense, licenseImageUrl: licenseUrl.replace(leadId, customerId),
  } } }) });
  await assert.rejects(invalid.uploadTestDriveLicense(leadId, {
    uri: 'blob:preview', file: new Blob(['x'], { type: 'image/png' }),
  }), /ảnh.*không hợp lệ/i);
});

test('sends the device URI as a native multipart file and reads private images through the configured Sales API', async () => {
  const parts = [];
  class NativeForm {
    append(...args) { parts.push(args); }
  }
  const sales = loadSales({
    baseUrl: salesBaseUrl, platform: 'android', formData: NativeForm,
    post: async (url, _, options) => {
      assert.equal(url, salesBaseUrl + licenseRoute);
      assert.equal(options.headers['Content-Type'], 'multipart/form-data');
      return { data: { data: uploadedLicense } };
    },
    get: async (url, options) => {
      assert.equal(url, licenseUrl);
      assert.equal(options.responseType, 'arraybuffer');
      return { data: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]).buffer,
        headers: { 'content-type': 'image/png' } };
    },
  });
  assert.equal(await sales.uploadTestDriveLicense(leadId, {
    uri: 'file:///verified.png', mimeType: 'image/png',
  }), licenseUrl);
  assert.deepEqual(parts.map(([key, file]) => [key, { ...file }]), [['file', {
    name: 'license.png', uri: 'file:///verified.png', type: 'image/png',
  }]]);
  assert.equal(await sales.getTestDriveLicense(leadId, licenseId), 'data:image/png;base64,iVBORw0KGgo=');
  await assert.rejects(sales.getTestDriveLicense(leadId, 'https://another.example.test/license.png'), /không hợp lệ/i);
});

test('reopens both demo receipts after reload without retaining the license photo', async () => {
  const storage = new Map();
  const sales = loadSales({ mock: true, storage });
  const [lead] = await sales.getAssignedLeads();
  const [vehicle] = await sales.getVehicleInventory();
  const appointment = await sales.createTestDrive({
    ...appointmentDraft,
    lead_id: lead.lead_id,
    vehicle_inventory_id: vehicle.vin,
    license_image_url: 'file:///license-demo.jpg',
  });
  const quote = await sales.submitQuickQuote({ ...quoteDraft, lead_id: lead.lead_id, variant_id: vehicle.variant_id });

  const reloaded = loadSales({ mock: true, storage });
  const { testDrives, quotations } = reloaded.getDemoSalesHistory();
  assert.equal(testDrives[0].appointment_id, appointment.appointment_id);
  assert.equal(testDrives[0].customer_name, lead.customer_name);
  assert.equal(testDrives[0].appointment_date, appointment.appointment_date);
  assert.equal(quotations[0].quotation_id, quote.quotation_id);
  assert.equal(quotations[0].total_amount, quote.total_amount);
  assert.equal(quotations[0].approval_status, 'PENDING');
  assert.ok([...storage.values()].every((value) => !value.includes('license-demo.jpg')));
  assert.deepEqual(Array.from(loadSales({ storage }).getDemoSalesHistory().testDrives), []);
  await assert.rejects(reloaded.createTestDrive({
    ...appointmentDraft, vehicle_inventory_id: vehicle.vin,
  }), /đã có lịch/i);
});

test('native history only opens records whose writes finished', async () => {
  const directories = new Set();
  const files = new Map();
  class Directory {
    constructor(parent, name) { this.uri = parent + '/' + name; }
    get exists() { return directories.has(this.uri); }
    create() { directories.add(this.uri); }
    list() {
      return [...files.keys()]
        .filter((path) => path.startsWith(this.uri + '/'))
        .map((path) => new File(this, path.slice(this.uri.length + 1)));
    }
  }
  let failWrite = false;
  class File {
    constructor(parent, name) { this.name = name; this.uri = parent.uri + '/' + name; }
    create() { files.set(this.uri, ''); }
    writeSync(content) {
      if (failWrite) throw new Error('Disk write interrupted');
      files.set(this.uri, content);
    }
    moveSync(target) {
      files.set(target.uri, files.get(this.uri));
      files.delete(this.uri);
    }
    textSync() { return files.get(this.uri); }
  }
  const options = { mock: true, platform: 'android', fileSystem: { Directory, File, Paths: { document: 'demo' } } };
  const created = await loadSales(options).submitQuickQuote(quoteDraft);
  failWrite = true;
  await assert.rejects(loadSales(options).submitQuickQuote(quoteDraft), /Chưa lưu được phiếu demo/i);
  assert.deepEqual(Array.from(loadSales(options).getDemoSalesHistory().quotations, (quote) => quote.quotation_id), [
    created.quotation_id,
  ]);
});

test('reads lead codes alongside UUIDs and keeps unscored leads unclassified', async () => {
  const sales = loadSales({ get: async (url, { params }) => {
    assert.equal(url, '/sales/leads');
    assert.equal(params.sort, 'aiScore,desc');
    return { data: { data: [
      { id: leadId, leadCode: null, customer: null, score: null, temperature: null, status: 'NEW', source: 'WEB_PORTAL' },
      {
        id: 'lead-scored', leadCode: 'LEAD-2026-0101', customerId,
        customer: { id: customerId, fullName: 'Khách A', phone: '0900000000' },
        score: 85, temperature: 'HOT', status: 'CONTACTED', source: 'REFERRAL',
      },
    ], meta: { page: 1, pageSize: 20, total: 2, totalPages: 1 } } };
  } });
  const [scored, unscored] = await sales.getAssignedLeads();
  assert.equal(scored.ai_score, 85);
  assert.equal(scored.lead_id, 'lead-scored');
  assert.equal(scored.lead_code, 'LEAD-2026-0101');
  assert.equal(scored.lead_status, 'CONTACTED');
  assert.equal(scored.ai_classification, 'HOT');
  assert.equal(scored.customer_id, customerId);
  assert.equal(scored.customer_name, 'Khách A');
  assert.equal(scored.customer_phone, '0900000000');
  assert.equal(scored.source, 'REFERRAL');
  assert.equal(unscored.lead_id, leadId);
  assert.equal(unscored.lead_code, undefined);
  assert.equal(unscored.ai_score, null);
  assert.equal(unscored.ai_classification, null);
});

test('creates a draft, reopens it from Sales and retries approval without recreating the draft', async () => {
  const draft = {
    id: 'qt-server', quotationCode: 'QT-SERVER-01', leadId, variantId: 12, salesStaffId: staffId,
    basePrice: 800000000, discountAmount: 25000000, registrationFeeEstimated: 80000000,
    insuranceEstimated: 12000000, accessoriesAmount: 0, totalAmount: 867000000,
    requiresManagerApproval: true, approvalStatus: 'DRAFT', createdAt: '2026-11-26T08:00:00+07:00',
  };
  let pending = draft;
  let submitted = 0;
  const calls = [];
  const sales = loadSales({
    get: async (url, { params }) => {
      assert.equal(url, '/sales/quotations');
      assert.equal(params.sort, 'createdAt,desc');
      return { data: { data: [pending], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } } };
    },
    post: async (url, body) => {
      calls.push(url);
      if (url === '/sales/quotations') {
        assert.deepEqual({ ...body }, {
          leadId, variantId: 12, basePrice: 800000000, discountAmount: 25000000,
          registrationFeeEstimated: 80000000, insuranceEstimated: 12000000,
        });
      } else {
        assert.equal(url, '/sales/quotations/qt-server/submit');
        assert.equal(body, undefined);
        if (++submitted === 1) throw new Error('Mất kết nối');
        pending = { ...draft, approvalStatus: 'PENDING' };
      }
      return { data: { data: pending } };
    },
  });
  const created = await sales.submitQuickQuote(quoteDraft);
  assert.equal(created.quotation_id, 'qt-server');
  assert.equal(created.quotation_code, 'QT-SERVER-01');
  assert.equal(created.total_amount, 867000000);
  assert.equal(created.requires_manager_approval, true);
  assert.equal(created.approval_status, 'DRAFT');
  assert.deepEqual(calls, ['/sales/quotations']);
  assert.equal((await sales.getRecentQuotations())[0].created_at, draft.createdAt);
  await assert.rejects(sales.submitQuotation(created.quotation_id), /Mất kết nối/i);
  assert.equal((await sales.getRecentQuotations())[0].approval_status, 'DRAFT');
  assert.equal((await sales.submitQuotation(created.quotation_id)).approval_status, 'PENDING');
  assert.equal((await sales.getRecentQuotations())[0].approval_status, 'PENDING');
  await assert.rejects(sales.submitQuickQuote({ ...quoteDraft, discount_amount: -1 }), /chiết khấu/i);
  await assert.rejects(sales.submitQuickQuote({ ...quoteDraft, discount_amount: 800000001 }), /chiết khấu/i);
  await assert.rejects(sales.submitQuickQuote({ ...quoteDraft, base_price: 0 }), /giá niêm yết/i);
  assert.equal(calls.filter((url) => url === '/sales/quotations').length, 1);
});

test('loads Sales test-drive history without returning private license URLs to the screen', async () => {
  const appointmentDate = '2026-11-26T10:30:00+07:00';
  const sales = loadSales({ get: async (url, { params }) => {
    assert.equal(url, '/sales/test-drives');
    assert.deepEqual({ ...params }, { page: 1, pageSize: 20, sort: 'appointmentDate,desc' });
    return { data: { data: [{
      id: 'td-server', leadId, customerId, salesStaffId: staffId, vin, appointmentDate,
      customer: { id: customerId, fullName: 'Khách đặt lịch' },
      status: 'COMPLETED', licenseImageUrl: appointmentDraft.license_image_url, feedbackNotes: 'Đã lái thử',
    }, {
      id: 'td-managed', leadId, customerId, salesStaffId: staffId, vin, appointmentDate,
      status: 'SCHEDULED', licenseImageUrl: licenseUrl,
    }, {
      id: 'td-other-lead-image', leadId, customerId, salesStaffId: staffId, vin, appointmentDate,
      status: 'SCHEDULED', licenseImageUrl: licenseUrl.replace(leadId, customerId),
    }] } };
  } });
  const [record, managed, wrongLead] = await sales.getRecentTestDrives();
  assert.equal(record.appointment_id, 'td-server');
  assert.equal(record.customer_name, 'Khách đặt lịch');
  assert.equal(record.vehicle_inventory_id, vin);
  assert.equal(record.appointment_date, appointmentDate);
  assert.equal(record.status, 'COMPLETED');
  assert.equal(record.feedback_notes, 'Đã lái thử');
  assert.equal(record.has_license_image, true);
  assert.equal(record.license_image_url, undefined);
  assert.equal(managed.license_image_id, licenseId);
  assert.equal(managed.license_image_url, undefined);
  assert.equal(wrongLead.license_image_id, undefined);
});

test('reserves a VIN against an approved quotation and uses the reservation returned by Sales', async () => {
  const quotationId = '44444444-4444-4444-4444-444444444444';
  const quote = {
    id: quotationId, quotationCode: 'BG-TEST-01', leadId, variantId: 12, salesStaffId: staffId,
    basePrice: 800000000, discountAmount: 0, registrationFeeEstimated: 0, insuranceEstimated: 0,
    totalAmount: 800000000, requiresManagerApproval: false, approvalStatus: 'APPROVED',
    createdAt: '2026-11-26T08:00:00+07:00',
  };
  const validUntil = '2096-03-01T08:00:00+07:00';
  const expiresAt = '2096-03-01T09:00:00+07:00';
  let writes = 0;
  const sales = loadSales({
    get: async (url, { params }) => {
      assert.equal(url, '/sales/quotations');
      assert.equal(params.leadId, leadId);
      assert.equal(params.variantId, 12);
      assert.equal(params.approvalStatus, 'APPROVED');
      return { data: { data: [
        { ...quote, validUntil }, { ...quote, variantId: 13 }, { ...quote, approvalStatus: 'PENDING' },
        { ...quote, validUntil: '2020-01-01T00:00:00Z' },
      ] } };
    },
    post: async (url, body) => {
      writes++;
      assert.equal(url, '/sales/vin-reservations');
      assert.deepEqual({ ...body }, { vin, leadId, quotationId, holdType: 'STOCK_HOLD' });
      return { data: { data: { ...body, id: 'reservation-1', salesStaffId: staffId, status: 'PENDING_DEPOSIT', expiresAt } } };
    },
  });
  const options = await sales.getApprovedQuotations(leadId, 12);
  assert.equal(options.length, 1);
  assert.equal(options[0].quotation_code, 'BG-TEST-01');
  await assert.rejects(sales.reserveVinWithQuotation(vin, { ...options[0], approval_status: 'DRAFT' }, 'STOCK_HOLD'), /đã duyệt/i);
  assert.equal(writes, 0);
  const reserved = await sales.reserveVinWithQuotation(vin.toLowerCase(), options[0], 'STOCK_HOLD');
  assert.equal(reserved.reservation_id, 'reservation-1');
  assert.equal(reserved.status, 'PENDING_DEPOSIT');
  assert.equal(reserved.expires_at, expiresAt);
});

test('keeps the demo VIN conflict and alternative independent of the Sales API', async () => {
  const sales = loadSales({ mock: true });
  const [candidate] = await sales.getVehicleInventory();
  const result = await sales.reserveDemoVin(candidate.vin, leadId, true);
  assert.equal(result.conflictSuggestion.status, 'INCOMING');
  assert.equal(result.conflictSuggestion.variant_id, candidate.variant_id);
  const replacement = await sales.reserveDemoVin(result.conflictSuggestion.vin, leadId);
  assert.equal(replacement.reservation.hold_type, 'PRE_ORDER_INCOMING');
  await assert.rejects(loadSales().reserveDemoVin(candidate.vin, leadId), /báo giá đã duyệt/i);
});

test('preserves the Sales HTTP status and business code for a VIN conflict', async () => {
  const { axiosClient: client } = loadAxiosModule(async (config) => {
    throw new axios.AxiosError('Conflict', 'ERR_BAD_REQUEST', config, undefined, {
      status: 409, data: { code: 'VIN_ALREADY_RESERVED', message: 'VIN reservation request could not be completed' },
    });
  });
  await assert.rejects(client.post('/sales/vin-reservations', {}), {
    status: 409, code: 'VIN_ALREADY_RESERVED', message: 'VIN reservation request could not be completed',
  });
});

test('uses the Sales JWT for private image calls and preserves a denied read', async () => {
  const { axiosClient: client, tokenStorage } = loadAxiosModule(async (config) => {
    assert.equal(config.headers.Authorization, 'Bearer test-sales-token');
    if (config.method === 'post') {
      return { data: { data: uploadedLicense }, status: 201, headers: {}, config };
    }
    assert.equal(config.url, licenseUrl);
    throw new axios.AxiosError('Forbidden', 'ERR_BAD_REQUEST', config, undefined, { status: 403 });
  });
  await tokenStorage.setToken('test-sales-token');
  const sales = loadSales({ baseUrl: salesBaseUrl, client });
  await sales.uploadTestDriveLicense(leadId, { uri: 'blob:preview', file: new Blob(['test'], { type: 'image/png' }) });
  await assert.rejects(sales.getTestDriveLicense(leadId, licenseId), { status: 403 });
});

test('looks up an incoming VIN from fresh Sales inventory for the same variant and skips reserved/contracted VINs', async () => {
  const alternateVin = 'RL4BZ3CDX00000005';
  let requests = 0;
  const sales = loadSales({
    get: async (url) => {
      requests++;
      assert.equal(url, '/sales/vin-reservations/inventory');
      return { data: { data: [
        { vin, modelId: 1, modelName: 'Toyota Corolla Cross', variantId: 12, variantName: '1.8HEV', color: 'Trắng', status: 'INCOMING', pdiStatus: 'PENDING', location: 'Cảng', hasActiveReservation: false, hasContract: false, canReserveStockHold: false, canReservePreOrder: true },
        { vin: 'RL4BZ3CDX00000002', modelId: 1, modelName: 'Toyota Corolla Cross', variantId: 13, variantName: '1.8V', color: 'Đen', status: 'INCOMING', pdiStatus: 'PENDING', location: 'Cảng', hasActiveReservation: false, hasContract: false, canReserveStockHold: false, canReservePreOrder: true },
        { vin: 'RL4BZ3CDX00000003', modelId: 1, modelName: 'Toyota Corolla Cross', variantId: 12, variantName: '1.8HEV', color: 'Đỏ', status: 'HOLD', pdiStatus: 'PASSED', location: 'Kho A', hasActiveReservation: true, hasContract: false, canReserveStockHold: false, canReservePreOrder: false },
        { vin: 'RL4BZ3CDX00000006', modelId: 1, modelName: 'Toyota Corolla Cross', variantId: 12, variantName: '1.8HEV', color: 'Bạc', status: 'INCOMING', pdiStatus: 'PENDING', location: 'Cảng', hasActiveReservation: true, hasContract: false, canReserveStockHold: false, canReservePreOrder: false },
        { vin: 'RL4BZ3CDX00000007', modelId: 1, modelName: 'Toyota Corolla Cross', variantId: 12, variantName: '1.8HEV', color: 'Bạc', status: 'INCOMING', pdiStatus: 'PENDING', location: 'Cảng', hasActiveReservation: false, hasContract: true, canReserveStockHold: false, canReservePreOrder: false },
        { vin: 'RKL-DEMO', modelId: 1, modelName: 'Toyota Corolla Cross', variantId: 12, variantName: '1.8HEV', color: 'Đỏ', status: 'INCOMING', pdiStatus: 'PENDING', location: 'Cảng', hasActiveReservation: false, hasContract: false, canReserveStockHold: false, canReservePreOrder: true },
        { vin: 'RL4BZ3CDX00000004', modelId: 1, modelName: 'Toyota Corolla Cross', variantId: 12, variantName: '1.8HEV', color: 'Đỏ', status: 'INCOMING', pdiStatus: 'PENDING', location: 'Cảng', hasActiveReservation: false, hasContract: false, canReserveStockHold: false, canReservePreOrder: true },
        { vin: alternateVin, modelId: 1, modelName: 'Toyota Corolla Cross', variantId: 12, variantName: '1.8HEV', color: 'Trắng Ngọc Trai', status: 'INCOMING', pdiStatus: 'PENDING', location: 'Đang về kho', hasActiveReservation: false, hasContract: false, canReserveStockHold: false, canReservePreOrder: true },
      ] } };
    },
  });
  const exclude = ['RL4BZ3CDX00000004'];
  const found = await sales.findIncomingVinAlternative(vin, 12, exclude);
  assert.equal(found?.vin, alternateVin);
  assert.equal(found?.model_id, 1);
  assert.equal(found?.model_name, 'Toyota Corolla Cross');
  assert.equal(found?.pdi_status, 'PENDING');
  assert.equal(found?.can_reserve_pre_order, true);
  assert.equal(await sales.findIncomingVinAlternative(vin, 12, [...exclude, alternateVin]), undefined);
  assert.equal(requests, 2);
});

test('supports MHF Toyota VINs for Innova Cross and Fortuner CBU reservations and incoming lookup', async () => {
  const mhfVin = 'MHFAB3CDX00000011';
  const mhfAlt = 'MHFAB3CDX00000012';
  const quotationId = '44444444-4444-4444-4444-444444444444';
  const expiresAt = '2096-03-01T09:00:00+07:00';
  const sales = loadSales({
    get: async (url) => {
      assert.equal(url, '/sales/vin-reservations/inventory');
      return { data: { data: [
        { vin: mhfVin, modelId: 7, modelName: 'Toyota Innova Cross', variantId: 25, variantName: '2.0V', color: 'Trắng', status: 'IN_WAREHOUSE', pdiStatus: 'PASSED', location: 'Kho B', hasActiveReservation: false, hasContract: false, canReserveStockHold: true, canReservePreOrder: false },
        { vin: mhfAlt, modelId: 7, modelName: 'Toyota Innova Cross', variantId: 25, variantName: '2.0V', color: 'Bạc', status: 'INCOMING', pdiStatus: 'PENDING', location: 'Đang vận chuyển', hasActiveReservation: false, hasContract: false, canReserveStockHold: false, canReservePreOrder: true },
      ] } };
    },
    post: async (url, body) => {
      assert.equal(url, '/sales/vin-reservations');
      assert.equal(body.vin, mhfVin);
      return { data: { data: { ...body, id: 'res-mhf', salesStaffId: staffId, status: 'PENDING_DEPOSIT', expiresAt } } };
    },
  });
  const quote = {
    quotation_id: quotationId, lead_id: leadId, variant_id: 25, sales_staff_id: staffId,
    base_price: 810000000, discount_amount: 0, registration_fee_estimated: 0, insurance_estimated: 0,
    total_amount: 810000000, requires_manager_approval: false, approval_status: 'APPROVED',
    created_at: '2026-12-08T08:00:00+07:00',
  };
  const reserved = await sales.reserveVinWithQuotation(mhfVin, quote, 'STOCK_HOLD');
  assert.equal(reserved.vin, mhfVin);
  const alt = await sales.findIncomingVinAlternative(mhfVin, 25, []);
  assert.equal(alt?.vin, mhfAlt);
});

test('falls back to vehicle-service /vehicles/inventory envelope when Sales inventory endpoint is unavailable (503/404) and does not mask 403', async () => {
  const calls = [];
  const salesWithFallback = loadSales({
    get: async (url) => {
      calls.push(url);
      if (url === '/sales/vin-reservations/inventory') {
        throw Object.assign(new Error('Feature realigning'), { status: 503 });
      }
      assert.equal(url, '/vehicles/inventory');
      return { data: { data: [
        {
          vin: 'MR2KUAAG4N0040869',
          modelId: 1,
          modelName: 'Toyota Corolla Cross',
          variantId: 1,
          variantName: 'Corolla Cross 1.8HEV Hybrid (2026) - Trắng Ngọc Trai',
          color: null,
          status: 'TEST_DRIVE',
          pdiStatus: 'PASSED',
          location: null,
        },
      ] } };
    },
  });

  const cars = await salesWithFallback.getVehicleInventory();
  assert.deepEqual(calls, ['/sales/vin-reservations/inventory', '/vehicles/inventory']);
  assert.equal(cars.length, 1);
  assert.equal(cars[0].vin, 'MR2KUAAG4N0040869');
  assert.equal(cars[0].model_id, 1);
  assert.equal(cars[0].variant_id, 1);
  assert.equal(cars[0].model_name, 'Toyota Corolla Cross');
  assert.equal(cars[0].pdi_status, 'PASSED');
  assert.equal(cars[0].color, 'Tiêu chuẩn');
  assert.equal(cars[0].location, 'Kho đại lý');
  assert.equal(cars[0].status, 'TEST_DRIVE');

  const deniedCalls = [];
  const salesDenied = loadSales({
    get: async (url) => {
      deniedCalls.push(url);
      throw Object.assign(new Error('Forbidden'), { status: 403 });
    },
  });
  await assert.rejects(salesDenied.getVehicleInventory(), { status: 403 });
  assert.deepEqual(deniedCalls, ['/sales/vin-reservations/inventory']);
});

test('maps AI scoring metadata, standalone lead contacts, 8 Toyota models and optional test-drive customerId', async () => {
  const appointmentDate = '2026-12-09T10:30:00+07:00';
  const sales = loadSales({
    get: async (url) => {
      if (url === '/sales/leads') {
        return { data: { data: [
          {
            id: 'lead-unsupported', leadCode: 'LEAD-2026-0201', customerId: null, customer: null,
            contactFullName: 'Trần Minh Khôi', contactPhone: '0909111222', contactEmail: 'khoi@example.test',
            interestedModelId: 6, source: 'SHOWROOM', status: 'NEW',
            score: 0, temperature: 'COLD', aiScoringStatus: 'UNSUPPORTED_INPUT', aiModelVersion: null, aiScoredAt: null,
          },
          {
            id: 'lead-scored-ai', leadCode: 'LEAD-2026-0202', customerId,
            customer: { id: customerId, fullName: 'Nguyễn Thị Lan', phone: '0912333444' },
            interestedModelId: 7, source: 'WEBSITE', status: 'CONTACTED',
            score: 82.5, temperature: 'HOT', aiScoringStatus: 'SCORED',
            aiModelVersion: 'rf-balanced-v1', aiScoredAt: '2026-12-08T09:00:00+07:00',
          },
        ] } };
      }
      assert.equal(url, '/sales/test-drives');
      return { data: { data: [{
        id: 'td-standalone', leadId: 'lead-unsupported', customerId: null, customer: null,
        salesStaffId: staffId, vin: 'MHFAB3CDX00000011', appointmentDate,
        status: 'SCHEDULED', licenseImageUrl: appointmentDraft.license_image_url,
      }] } };
    },
  });

  const [scored, standalone] = await sales.getAssignedLeads();
  assert.equal(scored.lead_id, 'lead-scored-ai');
  assert.equal(scored.ai_score, 82.5);
  assert.equal(scored.ai_classification, 'HOT');
  assert.equal(scored.ai_scoring_status, 'SCORED');
  assert.equal(scored.ai_model_version, 'rf-balanced-v1');
  assert.equal(scored.interested_model_name, 'Toyota Innova Cross');
  assert.equal(scored.is_converted_customer, true);

  assert.equal(standalone.lead_id, 'lead-unsupported');
  assert.equal(standalone.customer_name, 'Trần Minh Khôi');
  assert.equal(standalone.customer_phone, '0909111222');
  assert.equal(standalone.contact_email, 'khoi@example.test');
  assert.equal(standalone.is_converted_customer, false);
  assert.equal(standalone.interested_model_name, 'Toyota Fortuner');
  assert.equal(standalone.ai_score, null);
  assert.equal(standalone.ai_classification, null);
  assert.equal(standalone.ai_scoring_status, 'UNSUPPORTED_INPUT');

  const [drive] = await sales.getRecentTestDrives();
  assert.equal(drive.customer_id, null);
  assert.equal(drive.customer_name, 'Khách hàng');
});

test('creates a showroom Lead with strict payload, reads AI scoring result, and updates test-drive status and feedback', async () => {
  const driveId = '66666666-6666-4666-8666-666666666666';
  const appointmentDate = '2026-12-10T09:00:00+07:00';
  const calls = [];
  const sales = loadSales({
    post: async (url, body) => {
      calls.push(['POST', url, body]);
      assert.equal(url, '/sales/leads');
      assert.deepEqual({ ...body }, {
        contactFullName: 'Lê Minh Quân',
        contactPhone: '0909888777',
        contactEmail: 'quan@example.test',
        interestedModelId: 1,
        source: 'SHOWROOM_DIRECT',
        budgetMin: 800000000,
        budgetMax: 950000000,
      });
      return { data: { data: {
        id: leadId, leadCode: 'LEAD-2026-0301', customerId: null, customer: null,
        contactFullName: body.contactFullName, contactPhone: body.contactPhone, contactEmail: body.contactEmail,
        interestedModelId: 1, source: 'SHOWROOM_DIRECT', status: 'NEW',
        score: 88.4, temperature: 'HOT', aiScoringStatus: 'SCORED',
        aiModelVersion: 'rf-balanced-v1', aiScoredAt: '2026-12-09T08:00:00+07:00',
      } } };
    },
    patch: async (url, body) => {
      calls.push(['PATCH', url, body]);
      if (url.endsWith('/status')) {
        assert.equal(url, `/sales/test-drives/${driveId}/status`);
        assert.deepEqual({ ...body }, { status: 'COMPLETED' });
        return { data: { data: {
          id: driveId, leadId, customerId: null, salesStaffId: staffId, vin, appointmentDate,
          status: 'COMPLETED', licenseImageUrl: appointmentDraft.license_image_url,
        } } };
      }
      assert.equal(url, `/sales/test-drives/${driveId}/feedback`);
      assert.deepEqual({ ...body }, { feedbackNotes: 'Khách hài lòng cảm giác lái' });
      return { data: { data: {
        id: driveId, leadId, customerId: null, salesStaffId: staffId, vin, appointmentDate,
        status: 'COMPLETED', feedbackNotes: body.feedbackNotes, licenseImageUrl: appointmentDraft.license_image_url,
      } } };
    },
  });

  await assert.rejects(sales.createLead({
    contactFullName: 'A', contactPhone: '123', interestedModelId: 1, source: 'SHOWROOM_DIRECT',
  }), /9–15/);
  await assert.rejects(sales.createLead({
    contactFullName: 'A', contactPhone: '0909888777', interestedModelId: 1, source: 'SHOWROOM_DIRECT',
    budgetMin: 900000000, budgetMax: 700000000,
  }), /Ngân sách tối đa/);
  await assert.rejects(sales.createLead({
    contactFullName: 'A', contactPhone: '0909888777', interestedModelId: 1, source: 'SHOWROOM_DIRECT',
    budgetMax: 1e13 + 1,
  }), /Ngân sách tối đa.*hợp lệ/i);

  const created = await sales.createLead({
    contactFullName: ' Lê Minh Quân ',
    contactPhone: '0909888777',
    contactEmail: 'quan@example.test',
    interestedModelId: 1,
    source: 'SHOWROOM_DIRECT',
    budgetMin: 800000000,
    budgetMax: 950000000,
  });
  assert.equal(created.lead_code, 'LEAD-2026-0301');
  assert.equal(created.ai_score, 88.4);
  assert.equal(created.ai_classification, 'HOT');
  assert.equal(created.interested_model_name, 'Toyota Corolla Cross');

  const completed = await sales.updateTestDriveStatus(driveId, 'COMPLETED');
  assert.equal(completed.status, 'COMPLETED');
  const withFeedback = await sales.updateTestDriveFeedback(driveId, ' Khách hài lòng cảm giác lái ');
  assert.equal(withFeedback.feedback_notes, 'Khách hài lòng cảm giác lái');
  assert.equal(calls.length, 3);

  // Verify demo mode createLead (rf-clean-v2 8-model support) + test drive status/feedback persistence
  const demo = loadSales({ mock: true });
  const demoLead = await demo.createLead({
    contactFullName: 'Khách Demo Mới', contactPhone: '0911222333', interestedModelId: 6,
    source: 'SHOWROOM_DIRECT', budgetMin: 1000000000,
  });
  assert.equal(demoLead.ai_scoring_status, 'SCORED');
  assert.equal(demoLead.ai_model_version, 'rf-clean-v2');
  assert.equal(demoLead.ai_classification, 'HOT');
  const demoUnsupported = await demo.createLead({
    contactFullName: 'Khách Mẫu Ngoài', contactPhone: '0911222444', interestedModelId: 99,
    source: 'SHOWROOM_DIRECT', budgetMin: 1000000000,
  });
  assert.equal(demoUnsupported.ai_scoring_status, 'UNSUPPORTED_INPUT');
  assert.equal(demoUnsupported.ai_score, null);
  const demoDrive = await demo.createTestDrive({ ...appointmentDraft, lead_id: demoLead.lead_id });
  await assert.rejects(demo.updateTestDriveFeedback(demoDrive.appointment_id, 'Chưa xong'), /hoàn thành/i);
  await demo.updateTestDriveStatus(demoDrive.appointment_id, 'COMPLETED');
  await demo.updateTestDriveFeedback(demoDrive.appointment_id, 'Rất tốt');
  assert.equal(demo.getDemoSalesHistory().testDrives.find((d) => d.appointment_id === demoDrive.appointment_id)?.feedback_notes, 'Rất tốt');
});

test('maps Sales P26 test-drive vehicle info and reads appointment license image via P26 endpoint', async () => {
  const driveId = '77777777-7777-4777-8777-777777777777';
  const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]).buffer;
  const requestedUrls = [];
  const sales = loadSales({
    baseUrl: 'https://sales.example.test/api/v1',
    get: async (url) => {
      requestedUrls.push(url);
      if (url === 'https://sales.example.test/api/v1/sales/test-drives') {
        return {
          data: {
            data: [{
              id: driveId,
              leadId,
              customerId: null,
              salesStaffId: staffId,
              vin: 'MHFAB3GS00000112A',
              appointmentDate: '2026-12-16T14:00:00+07:00',
              status: 'SCHEDULED',
              licenseImageUrl: `https://sales.example.test/api/v1/sales/test-drives/${driveId}/license-image`,
              modelId: 6,
              modelName: 'Toyota Fortuner',
              variantId: 21,
              variantName: '2.8L Legender 4x4 AT',
            }],
          },
        };
      }
      if (url === `https://sales.example.test/api/v1/sales/test-drives/${driveId}/license-image`) {
        return { data: pngBytes, headers: { 'content-type': 'image/png' } };
      }
      assert.fail(`Unexpected GET ${url}`);
    },
  });

  const [drive] = await sales.getRecentTestDrives();
  assert.equal(drive.model_id, 6);
  assert.equal(drive.model_name, 'Toyota Fortuner');
  assert.equal(drive.variant_id, 21);
  assert.equal(drive.variant_name, '2.8L Legender 4x4 AT');
  assert.equal(drive.has_license_image, true);

  await assert.rejects(sales.getAppointmentLicenseImage('not-a-uuid'), /không hợp lệ/i);
  const dataUrl = await sales.getAppointmentLicenseImage(driveId);
  assert.ok(dataUrl.startsWith('data:image/png;base64,'));
  assert.deepEqual(requestedUrls, [
    'https://sales.example.test/api/v1/sales/test-drives',
    `https://sales.example.test/api/v1/sales/test-drives/${driveId}/license-image`,
  ]);
});

test('loads Sales vehicle catalog models and variants and deduplicates repeated model prefixes', async () => {
  const { salesService: sales, formatVehicleDisplayName } = loadSalesModule({
    baseUrl: 'https://sales.example.test/api/v1',
    get: async (url) => {
      if (url === 'https://sales.example.test/api/v1/sales/vehicle-catalog/models') {
        return {
          data: {
            data: [
              { id: 3, modelCode: 'HILUX', modelName: 'Toyota Hilux', segment: 'PICKUP', manufacturer: 'TMT' },
              { id: 1, modelCode: 'COROLLA-CROSS', modelName: 'Toyota Corolla Cross', segment: 'SUV', manufacturer: 'TMT' },
            ],
          },
        };
      }
      if (url === 'https://sales.example.test/api/v1/sales/vehicle-catalog/models/1/variants') {
        return {
          data: {
            data: [
              { id: 4, modelId: 1, name: 'Corolla Cross 1.8G (2023) - Bạc', price: 755000000 },
              { id: 1, modelId: 1, name: 'Corolla Cross 1.8HEV Hybrid (2026) - Trắng Ngọc Trai', price: 873000000 },
            ],
          },
        };
      }
      if (url === 'https://sales.example.test/api/v1/sales/vehicle-catalog/models/3/variants') {
        return {
          data: {
            data: [
              { id: 9, modelId: 3, name: 'Hilux 2.8G 4x4 AT Adventure - Đỏ', price: 999000000 },
            ],
          },
        };
      }
      assert.fail(`Unexpected GET ${url}`);
    },
  });

  const catalog = await sales.getVehicleCatalog();
  assert.deepEqual(Array.from(catalog.models, (m) => m.id), [1, 3]);
  assert.deepEqual(Array.from(catalog.variants, (v) => v.variant_id), [1, 4, 9]);
  assert.equal(catalog.variants[0].model_name, 'Toyota Corolla Cross');
  assert.equal(catalog.variants[0].listed_price, 873000000);
  assert.equal(catalog.variants[0].color, 'Trắng Ngọc Trai');
  assert.equal(catalog.variants[2].color, 'Đỏ');

  assert.equal(
    formatVehicleDisplayName('Toyota Corolla Cross', 'Corolla Cross 1.8HEV Hybrid (2026) - Trắng Ngọc Trai'),
    'Toyota Corolla Cross · 1.8HEV Hybrid (2026) - Trắng Ngọc Trai',
  );
  assert.equal(
    formatVehicleDisplayName('Toyota Fortuner', '2.8L Legender 4x4 AT'),
    'Toyota Fortuner · 2.8L Legender 4x4 AT',
  );
  assert.equal(
    formatVehicleDisplayName('Toyota Camry', 'Toyota Camry 2.5Q'),
    'Toyota Camry · 2.5Q',
  );
  assert.equal(formatVehicleDisplayName(null, 'Chỉ phiên bản'), 'Chỉ phiên bản');
  assert.equal(formatVehicleDisplayName('', ''), '');
});

test('lists and cancels Sales VIN reservations with policy error handling and demo inventory release', async () => {
  const resId = '88888888-8888-4888-8888-888888888801';
  const lockedId = '88888888-8888-4888-8888-888888888802';
  const contractedId = '88888888-8888-4888-8888-888888888803';
  const calls = [];
  const sales = loadSales({
    get: async (url, config) => {
      calls.push(['GET', url, config?.params]);
      assert.equal(url, '/sales/vin-reservations');
      return {
        data: {
          data: [
            {
              id: resId,
              vin,
              leadId,
              quotationId: '44444444-4444-4444-8444-444444444444',
              salesStaffId: staffId,
              holdType: 'STOCK_HOLD',
              status: 'PENDING_DEPOSIT',
              expiresAt: '2026-12-20T18:00:00+07:00',
              createdAt: '2026-12-19T18:00:00+07:00',
            },
            {
              id: lockedId,
              vin: 'MHFAB3CDX00000088',
              leadId,
              salesStaffId: staffId,
              holdType: 'PRE_ORDER_INCOMING',
              status: 'LOCKED',
              expiresAt: '2026-12-22T18:00:00+07:00',
            },
          ],
        },
      };
    },
    post: async (url, body) => {
      calls.push(['POST', url, body]);
      if (url === `/sales/vin-reservations/${resId}/cancel`) {
        assert.deepEqual({ ...body }, { reason: 'Khách đổi màu xe' });
        return {
          data: {
            data: {
              id: resId,
              vin,
              leadId,
              salesStaffId: staffId,
              holdType: 'STOCK_HOLD',
              status: 'CANCELLED',
              expiresAt: '2026-12-20T18:00:00+07:00',
              releaseReason: 'Khách đổi màu xe',
            },
          },
        };
      }
      if (url === `/sales/vin-reservations/${lockedId}/cancel`) {
        throw Object.assign(new Error('Forbidden'), { status: 403 });
      }
      if (url === `/sales/vin-reservations/${contractedId}/cancel`) {
        throw Object.assign(new Error('Unprocessable'), { status: 422, code: 'RESERVATION_HAS_CONTRACT' });
      }
      assert.fail(`Unexpected POST ${url}`);
    },
  });

  const rows = await sales.listVinReservations();
  assert.equal(rows.length, 2);
  assert.equal(rows[0].reservation_id, resId);
  assert.equal(rows[0].status, 'PENDING_DEPOSIT');
  assert.equal(rows[1].status, 'LOCKED');

  const cancelled = await sales.cancelVinReservation(resId, ' Khách đổi màu xe ');
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(cancelled.release_reason, 'Khách đổi màu xe');

  await assert.rejects(sales.cancelVinReservation(lockedId), /Trưởng phòng kinh doanh/i);
  await assert.rejects(sales.cancelVinReservation(contractedId), /hợp đồng mua bán/i);
  await assert.rejects(sales.cancelVinReservation('bad-id'), /không hợp lệ/i);

  // Demo mode: hold -> list -> cancel -> VIN restored to available inventory
  const demo = loadSales({ mock: true });
  const initialInv = await demo.getVehicleInventory();
  const readyCar = initialInv.find((c) => c.status === 'IN_WAREHOUSE');
  assert.ok(readyCar);
  const { reservation } = await demo.reserveDemoVin(readyCar.vin, leadId, false);
  assert.ok(reservation);
  const demoList = await demo.listVinReservations();
  assert.ok(demoList.some((r) => r.reservation_id === reservation.reservation_id && r.status === 'PENDING_DEPOSIT'));
  const demoCancelled = await demo.cancelVinReservation(reservation.reservation_id);
  assert.equal(demoCancelled.status, 'CANCELLED');
  const restoredInv = await demo.getVehicleInventory();
  assert.equal(restoredInv.find((c) => c.vin === readyCar.vin)?.status, 'IN_WAREHOUSE');
});

test('persists shift session in native SecureStore, restores with rotation, clears on signOut, and tracks network banner state', async () => {
  const env = { EXPO_PUBLIC_API_BASE_URL: 'https://gateway.example.test/api/v1' };
  const store = new Map();
  const secureStore = {
    getItemAsync: async (key) => store.get(key) ?? null,
    setItemAsync: async (key, val) => { store.set(key, val); },
    deleteItemAsync: async (key) => { store.delete(key); },
  };
  const makeTokens = (accessToken, refreshToken, expiresIn) => ({
    data: { accessToken, refreshToken, expiresIn, tokenType: 'Bearer', user: { id: staffId, roles: ['TECHNICIAN'] } },
  });

  // 1. First launch: signIn persists encrypted session to native SecureStore
  const firstLaunch = loadAxiosModule(async (config) => {
    if (config.url.endsWith('/login')) {
      return { status: 200, statusText: 'OK', headers: {}, config, data: makeTokens('tok-1', 'ref-1', 10) };
    }
    assert.fail(`Unexpected firstLaunch call ${config.url}`);
  }, env, { platform: 'ios', secureStore });

  assert.equal(await firstLaunch.identitySession.signIn('tech.staff01', 'pw', ['TECHNICIAN']), 'TECHNICIAN');
  assert.equal(store.size, 1);

  // 2. Cold restart: restoreSession reads SecureStore and rotates expiring access token
  let unauthorizedPopups = 0;
  const secondLaunch = loadAxiosModule(async (config) => {
    if (config.url.endsWith('/refresh')) {
      const body = JSON.parse(config.data);
      assert.equal(body.refreshToken, 'ref-1');
      return { status: 200, statusText: 'OK', headers: {}, config, data: makeTokens('tok-2', 'ref-2', 3600) };
    }
    if (config.url.endsWith('/logout')) {
      return { status: 200, statusText: 'OK', headers: {}, config, data: {} };
    }
    assert.fail(`Unexpected secondLaunch call ${config.url}`);
  }, env, { platform: 'ios', secureStore });
  secondLaunch.registerAuthSessionCallbacks({ onUnauthorized: () => { unauthorizedPopups += 1; } });

  const restored = await secondLaunch.identitySession.restoreSession(['SERVICE_ADVISOR', 'TECHNICIAN', 'CAR_SALES_STAFF']);
  assert.equal(restored, 'TECHNICIAN');
  assert.equal(await secondLaunch.identitySession.accessToken('TECHNICIAN'), 'tok-2');
  assert.equal(unauthorizedPopups, 0);

  // Network banner state transitions
  secondLaunch.reportNetworkError('Mất kết nối tạm thời');
  assert.equal(secondLaunch.getNetworkIssueSnapshot(), 'Mất kết nối tạm thời');
  secondLaunch.reportNetworkSuccess();
  assert.equal(secondLaunch.getNetworkIssueSnapshot(), null);

  // Sign out wipes SecureStore
  await secondLaunch.identitySession.signOut();
  assert.equal(store.size, 0);
});

test('biometricAuth binds strictly to enrolled user/role, forces Identity refresh on unlock, preserves on offline, and wipes on revoke', async () => {
  const env = { EXPO_PUBLIC_API_BASE_URL: 'https://gateway.example.test/api/v1' };
  const store = new Map();
  const secureStore = {
    getItemAsync: async (key) => store.get(key) ?? null,
    setItemAsync: async (key, val) => { store.set(key, val); },
    deleteItemAsync: async (key) => { store.delete(key); },
  };
  let refreshCalls = 0;
  let refreshMode = 'ok';
  const makeTokens = (accessToken, refreshToken, expiresIn, roles = ['CAR_SALES_STAFF'], id = staffId) => ({
    data: { accessToken, refreshToken, expiresIn, tokenType: 'Bearer', user: { id, roles } },
  });

  const axiosMod = loadAxiosModule(async (config) => {
    if (config.url.endsWith('/login')) {
      return { status: 200, statusText: 'OK', headers: {}, config, data: makeTokens('tok-1', 'ref-1', 3600) };
    }
    if (config.url.endsWith('/refresh')) {
      refreshCalls += 1;
      if (refreshMode === 'offline') {
        const netErr = new Error('Network Error');
        netErr.isAxiosError = true;
        throw netErr;
      }
      if (refreshMode === 'revoked') {
        const err = new Error('Unauthorized');
        err.isAxiosError = true;
        err.response = { status: 401, data: { message: 'Token revoked' } };
        throw err;
      }
      return { status: 200, statusText: 'OK', headers: {}, config, data: makeTokens('tok-2', 'ref-2', 3600) };
    }
    if (config.url.endsWith('/logout')) {
      return { status: 200, statusText: 'OK', headers: {}, config, data: {} };
    }
    assert.fail(`Unexpected request ${config.url}`);
  }, env, { platform: 'ios', secureStore });

  let authResult = { success: true };
  const loadBiometric = () => {
    const filename = join(__dirname, '../src/services/biometricAuth.ts');
    const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    });
    const exports = {};
    runInNewContext(outputText, {
      exports,
      require: (name) => {
        if (name === 'react-native') return { Platform: { OS: 'ios' } };
        if (name === 'expo-secure-store') return secureStore;
        if (name === 'expo-local-authentication') {
          return {
            AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2 },
            hasHardwareAsync: async () => true,
            isEnrolledAsync: async () => true,
            supportedAuthenticationTypesAsync: async () => [2],
            authenticateAsync: async () => authResult,
          };
        }
        if (name === './axiosClient') return axiosMod;
        assert.fail(`Unexpected import ${name}`);
      },
    }, { filename });
    return exports.biometricAuth;
  };

  const biometricAuth = loadBiometric();
  await axiosMod.identitySession.signIn('sales.staff01', 'secret-pw', ['CAR_SALES_STAFF']);

  // 1. Offer enrollment & enroll Face ID (verify no password stored anywhere in SecureStore)
  const cap = await biometricAuth.canOfferEnrollment('CAR_SALES_STAFF', staffId);
  assert.equal(cap?.label, 'Face ID');
  const enrollRes = await biometricAuth.enrollCurrentAccount({
    role: 'CAR_SALES_STAFF',
    username: 'sales.staff01',
    userId: staffId,
  });
  assert.equal(enrollRes.ok, true);
  assert.equal([...store.values()].some((val) => val.includes('secret-pw')), false);

  // Already enrolled for same role+user -> don't re-prompt
  assert.equal(await biometricAuth.canOfferEnrollment('CAR_SALES_STAFF', staffId), null);

  // 2. Quick Lock clears RAM session without wiping SecureStore or biometric enrollment
  axiosMod.identitySession.lockSession();
  assert.equal(axiosMod.identitySession.userId('CAR_SALES_STAFF'), undefined);
  const profile = await biometricAuth.getEnrolledProfile();
  assert.equal(profile?.role, 'CAR_SALES_STAFF');
  assert.equal(profile?.username, 'sales.staff01');

  // 3. Cross-role check fails closed (Sales enrollment cannot unlock Technician)
  assert.equal(
    (await axiosMod.identitySession.restoreSessionWithStatus(['TECHNICIAN'], { forceRefresh: true })).status,
    'expired',
  );
  // Re-sign-in & re-enroll after cross-role wipe test
  await axiosMod.identitySession.signIn('sales.staff01', 'secret-pw', ['CAR_SALES_STAFF']);
  await biometricAuth.enrollCurrentAccount({ role: 'CAR_SALES_STAFF', username: 'sales.staff01', userId: staffId });
  axiosMod.identitySession.lockSession();

  // 4. Offline error keeps enrollment intact for retry
  refreshMode = 'offline';
  const offlineRes = await biometricAuth.authenticateAndUnlock(await biometricAuth.getEnrolledProfile());
  assert.equal(offlineRes.ok, false);
  assert.equal(offlineRes.reason, 'offline');
  assert.ok(await biometricAuth.getEnrolledProfile());

  // 5. Successful Face ID unlock forces live Identity /refresh even with unexpired accessToken
  refreshMode = 'ok';
  const beforeCalls = refreshCalls;
  const okRes = await biometricAuth.authenticateAndUnlock(await biometricAuth.getEnrolledProfile());
  assert.equal(okRes.ok, true);
  assert.equal(okRes.role, 'CAR_SALES_STAFF');
  assert.equal(refreshCalls, beforeCalls + 1);
  assert.equal(await axiosMod.identitySession.accessToken('CAR_SALES_STAFF'), 'tok-2');

  // 6. Server revocation (401) fails closed and wipes BOTH SecureStore session & Face ID enrollment
  axiosMod.identitySession.lockSession();
  refreshMode = 'revoked';
  const revokedRes = await biometricAuth.authenticateAndUnlock(await biometricAuth.getEnrolledProfile());
  assert.equal(revokedRes.ok, false);
  assert.equal(revokedRes.reason, 'expired');
  assert.equal(store.size, 0);
});

test('maps PR #231 vehicle-service salesStatus on fallback inventory and derives hold/contract flags safely', async () => {
  const sales = loadSales({
    get: async (url) => {
      if (url === '/sales/vin-reservations/inventory') {
        throw Object.assign(new Error('Sales inventory feature off'), { status: 503 });
      }
      assert.equal(url, '/vehicles/inventory');
      return {
        data: {
          data: [
            {
              vin: 'MR2KUAAG4N0050001',
              modelId: 1,
              modelName: 'Toyota Corolla Cross',
              variantId: 1,
              variantName: 'Corolla Cross 1.8HEV',
              color: 'Trắng',
              status: 'IN_WAREHOUSE',
              pdiStatus: 'PASSED',
              location: 'Kho A',
              salesStatus: 'HELD',
            },
            {
              vin: 'MR2KUAAG4N0050002',
              modelId: 1,
              modelName: 'Toyota Corolla Cross',
              variantId: 1,
              variantName: 'Corolla Cross 1.8HEV',
              color: 'Đen',
              status: 'IN_WAREHOUSE',
              pdiStatus: 'PASSED',
              location: 'Kho A',
              salesStatus: 'CONTRACTED',
            },
            {
              vin: 'MR2KUAAG4N0050003',
              modelId: 1,
              modelName: 'Toyota Corolla Cross',
              variantId: 1,
              variantName: 'Corolla Cross 1.8HEV',
              color: 'Bạc',
              status: 'INCOMING',
              pdiStatus: 'PENDING',
              location: 'Cảng Cát Lái',
              salesStatus: 'NO_ACTIVE_SALE',
            },
            {
              vin: 'MR2KUAAG4N0050004',
              modelId: 1,
              modelName: 'Toyota Corolla Cross',
              variantId: 1,
              variantName: 'Corolla Cross 1.8HEV',
              color: 'Đỏ',
              status: 'INCOMING',
              pdiStatus: 'PENDING',
              location: 'Cảng Cát Lái',
              salesStatus: 'UNKNOWN',
            },
          ],
        },
      };
    },
  });

  const cars = await sales.getVehicleInventory();
  assert.equal(cars.length, 4);
  assert.equal(cars[0].sales_status, 'HELD');
  assert.equal(cars[0].has_active_reservation, true);
  assert.equal(cars[0].has_contract, undefined);

  assert.equal(cars[1].sales_status, 'CONTRACTED');
  assert.equal(cars[1].has_contract, true);
  assert.equal(cars[1].has_active_reservation, undefined);

  assert.equal(cars[2].sales_status, 'NO_ACTIVE_SALE');
  assert.equal(cars[2].has_active_reservation, undefined);
  assert.equal(cars[2].has_contract, undefined);

  assert.equal(cars[3].sales_status, 'UNKNOWN');
  assert.equal(cars[3].has_active_reservation, undefined);
  assert.equal(cars[3].has_contract, undefined);
});

test('Android biometric uses compact v2 SecureStore without accessToken, passes Android prompt options, and keeps shift active on clearEnrollment', async () => {
  const env = { EXPO_PUBLIC_API_BASE_URL: 'https://gateway.example.test/api/v1' };
  const store = new Map();
  let blockWrites = false;
  const secureStore = {
    getItemAsync: async (key) => store.get(key) ?? null,
    setItemAsync: async (key, val) => {
      if (blockWrites) throw new Error('KeyStore write error');
      store.set(key, val);
    },
    deleteItemAsync: async (key) => { store.delete(key); },
  };
  const hugeAccessToken = `eyJhbGciOiJSUzI1NiJ9.${'A'.repeat(1800)}.sig`;
  const axiosMod = loadAxiosModule(async (config) => {
    if (config.url.endsWith('/login') || config.url.endsWith('/refresh')) {
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: {
          data: {
            accessToken: hugeAccessToken,
            refreshToken: 'ref-android-compact',
            expiresIn: 900,
            tokenType: 'Bearer',
            user: { id: staffId, username: 'service.advisor', roles: ['SERVICE_ADVISOR'] },
          },
        },
      };
    }
    if (config.url.endsWith('/logout')) {
      return { status: 200, statusText: 'OK', headers: {}, config, data: {} };
    }
    assert.fail(`Unexpected request ${config.url}`);
  }, env, { platform: 'android', secureStore });

  let supportedTypes = [1];
  let authResult = { success: true };
  let lastAuthOptions = null;
  const loadAndroidBiometric = () => {
    const filename = join(__dirname, '../src/services/biometricAuth.ts');
    const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    });
    const exports = {};
    runInNewContext(outputText, {
      exports,
      setTimeout,
      require: (name) => {
        if (name === 'react-native') return { Platform: { OS: 'android' } };
        if (name === 'expo-secure-store') return secureStore;
        if (name === 'expo-local-authentication') {
          return {
            AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2 },
            hasHardwareAsync: async () => true,
            isEnrolledAsync: async () => true,
            supportedAuthenticationTypesAsync: async () => supportedTypes,
            authenticateAsync: async (opts) => {
              lastAuthOptions = opts;
              return authResult;
            },
          };
        }
        if (name === './axiosClient') return axiosMod;
        assert.fail(`Unexpected import ${name}`);
      },
    }, { filename });
    return exports.biometricAuth;
  };

  const biometricAuth = loadAndroidBiometric();
  await axiosMod.identitySession.signIn('service.advisor', 'pw-123', ['SERVICE_ADVISOR']);
  assert.equal(axiosMod.identitySession.username('SERVICE_ADVISOR'), 'service.advisor');

  // Compact v2 SecureStore record omits the 1.8KB RS256 accessToken so Android never hits 2KB cap
  const storedSessionRaw = store.get('mekong_auto_3s_staff_session_v1');
  assert.ok(storedSessionRaw);
  assert.equal(storedSessionRaw.includes(hugeAccessToken), false);
  assert.ok(storedSessionRaw.length < 400);

  // Android fingerprint-only reports Vân tay + androidFaceHint; dual sensors report Vân tay / Khuôn mặt
  const fpCap = await biometricAuth.getCapability();
  assert.equal(fpCap.label, 'Vân tay');
  assert.match(fpCap.androidFaceHint ?? '', /Android/i);

  supportedTypes = [1, 2];
  const dualCap = await biometricAuth.getCapability();
  assert.equal(dualCap.label, 'Vân tay / Khuôn mặt');
  supportedTypes = [1];

  // Cancelled & lockout errors return structured outcomes instead of silent failure
  authResult = { success: false, error: 'user_cancel' };
  const cancelledRes = await biometricAuth.enrollCurrentAccount({
    role: 'SERVICE_ADVISOR',
    username: 'service.advisor',
    userId: staffId,
  });
  assert.equal(cancelledRes.ok, false);
  assert.equal(cancelledRes.cancelled, true);

  authResult = { success: false, error: 'lockout' };
  const lockoutRes = await biometricAuth.enrollCurrentAccount({
    role: 'SERVICE_ADVISOR',
    username: 'service.advisor',
    userId: staffId,
  });
  assert.equal(lockoutRes.ok, false);
  assert.match(lockoutRes.error ?? '', /tạm khóa/i);

  // SecureStore failure surfaces error and does not leave orphan enrollment
  authResult = { success: true };
  blockWrites = true;
  const blockedRes = await biometricAuth.enrollCurrentAccount({
    role: 'SERVICE_ADVISOR',
    username: 'service.advisor',
    userId: staffId,
  });
  assert.equal(blockedRes.ok, false);
  assert.match(blockedRes.error ?? '', /phiên mã hóa/i);
  blockWrites = false;

  // Successful Android enrollment passes weak+no-confirm options and persists cleanly
  const okEnroll = await biometricAuth.enrollCurrentAccount({
    role: 'SERVICE_ADVISOR',
    username: 'service.advisor',
    userId: staffId,
  });
  assert.equal(okEnroll.ok, true);
  assert.equal(lastAuthOptions?.biometricsSecurityLevel, 'weak');
  assert.equal(lastAuthOptions?.requireConfirmation, false);
  assert.match(lastAuthOptions?.promptSubtitle ?? '', /service\.advisor/);

  // Toggling OFF inside Security Settings clears biometric binding while keeping active shift intact
  await biometricAuth.clearEnrollment();
  assert.equal(await biometricAuth.isEnrolledForRole('SERVICE_ADVISOR'), false);
  assert.equal(axiosMod.identitySession.userId('SERVICE_ADVISOR'), staffId);
});

test('exposes real Identity session profile fields and tracks live network sync timestamps across failures and recovery', async () => {
  const env = { EXPO_PUBLIC_API_BASE_URL: 'https://gateway.example.test/api/v1' };
  let failNext = false;
  const mod = loadAxiosModule(async (config) => {
    if (config.url.endsWith('/login')) {
      return {
        config,
        status: 200,
        data: {
          data: {
            accessToken: 'jwt-profile-test',
            refreshToken: 'refresh-profile-test',
            expiresIn: 3600,
            tokenType: 'Bearer',
            user: {
              id: staffId,
              username: 'service.advisor',
              displayName: 'Nguyễn Minh Trí',
              email: 'tri.nguyen@mekongauto3s.vn',
              phone: '0909888777',
              department: 'Xưởng Dịch vụ 3S',
              roles: ['ROLE_SERVICE_ADVISOR'],
            },
          },
        },
      };
    }
    if (config.url.endsWith('/logout')) {
      return { config, status: 200, data: {} };
    }
    if (failNext) {
      throw new axios.AxiosError('Network Error', 'ERR_NETWORK', config);
    }
    return { config, status: 200, data: { data: [] } };
  }, env);

  assert.equal(mod.identitySession.profile('SERVICE_ADVISOR'), null);
  assert.equal(mod.getNetworkSyncSnapshot().lastSyncedAt, null);
  assert.equal(mod.getNetworkSyncSnapshot().issue, null);

  await mod.identitySession.signIn('service.advisor', 'MekongAuto@2026', ['SERVICE_ADVISOR']);
  const profile = mod.identitySession.profile('SERVICE_ADVISOR');
  assert.ok(profile);
  assert.equal(profile.userId, staffId);
  assert.equal(profile.username, 'service.advisor');
  assert.equal(profile.displayName, 'Nguyễn Minh Trí');
  assert.equal(profile.email, 'tri.nguyen@mekongauto3s.vn');
  assert.equal(profile.phone, '0909888777');
  assert.equal(profile.department, 'Xưởng Dịch vụ 3S');
  assert.ok(profile.signedInAt > 0);
  assert.ok(profile.expiresAt > profile.signedInAt);
  assert.equal(mod.identitySession.profile('TECHNICIAN'), null);

  // Successful Identity login stamps lastSyncedAt immediately
  const afterLoginSync = mod.getNetworkSyncSnapshot();
  assert.equal(afterLoginSync.issue, null);
  assert.ok(typeof afterLoginSync.lastSyncedAt === 'number' && afterLoginSync.lastSyncedAt > 0);

  // Offline HTTP error sets issue while preserving lastSyncedAt
  failNext = true;
  await assert.rejects(mod.axiosClient.get('/workshop/receptions'), /kết nối/i);
  const offlineSnap = mod.getNetworkSyncSnapshot();
  assert.ok(offlineSnap.issue && offlineSnap.issue.length > 0);
  assert.equal(offlineSnap.lastSyncedAt, afterLoginSync.lastSyncedAt);

  // Next successful request clears issue and refreshes snapshot
  failNext = false;
  await mod.axiosClient.get('/workshop/receptions');
  const recoveredSnap = mod.getNetworkSyncSnapshot();
  assert.equal(recoveredSnap.issue, null);
  assert.ok(recoveredSnap.lastSyncedAt >= afterLoginSync.lastSyncedAt);

  await mod.identitySession.signOut();
  assert.equal(mod.identitySession.profile('SERVICE_ADVISOR'), null);

  // Verify subscribeActiveStaffUser emits signIn -> lock -> signOut events accurately
  const userEvents = [];
  const unsubUser = mod.subscribeActiveStaffUser((uid, reason) => userEvents.push(`${reason}:${uid ?? 'null'}`));
  await mod.identitySession.signIn('service.advisor', 'MekongAuto@2026', ['SERVICE_ADVISOR']);
  assert.equal(mod.getActiveStaffUserIdSnapshot(), staffId);
  mod.identitySession.lockSession();
  assert.equal(mod.getActiveStaffUserIdSnapshot(), null);
  await mod.identitySession.signIn('service.advisor', 'MekongAuto@2026', ['SERVICE_ADVISOR']);
  await mod.identitySession.signOut();
  unsubUser();
  assert.deepEqual(userEvents, [
    `signIn:${staffId}`,
    'lock:null',
    `signIn:${staffId}`,
    'signOut:null',
  ]);
});

test('handles PR #246 customer test drive requests: list, confirm (existing & new with retry-safe upload), reject, and Vietnamese errors', async () => {
  const reqId1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  const reqId2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  const existingAptId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
  const createdAptId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  const imageId = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
  const uploadedLicenseUrl = `https://gateway.example.test/api/v1/sales/test-drives/license-images/${leadId}/${imageId}`;
  const vin = 'MHFAB12C3D4567890';
  const futureDate = '15/01/2027 - 10:30';
  let uploadCalls = 0;
  let confirmNewCalls = 0;

  const baseReq = (overrides = {}) => ({
    id: reqId1,
    requestCode: 'TDR-2026-0001',
    customerUserId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
    customerId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
    contactFullName: 'Nguyễn Minh Quân',
    contactPhone: '0909123456',
    contactEmail: 'quan@example.com',
    modelCode: 'CAMRY',
    trimId: 'CAMRY-25Q',
    trimName: 'Camry 2.5Q',
    preferredStartAt: '2027-01-15T03:30:00Z',
    preferredEndAt: '2027-01-15T04:30:00Z',
    location: 'Showroom Mekong Auto 3S',
    note: 'Muốn trải nghiệm bản Hybrid',
    status: 'PENDING',
    assignedSalesStaffId: staffId,
    createdAt: '2026-12-28T08:00:00Z',
    updatedAt: '2026-12-28T08:00:00Z',
    ...overrides,
  });

  const salesMod = loadSalesModule({
    platform: 'ios',
    baseUrl: 'https://gateway.example.test/api/v1',
    formData: class { append() {} },
    get: async (url, config) => {
      assert.equal(url, 'https://gateway.example.test/api/v1/sales/test-drive-requests');
      // CAR_SALES_STAFF must never send assignedSalesStaffId or unassignedOnly
      assert.equal(config.params.assignedSalesStaffId, undefined);
      assert.equal(config.params.unassignedOnly, undefined);
      assert.equal(config.params.page, 1);
      assert.equal(config.params.pageSize, 100);
      return { data: { data: [baseReq(), baseReq({ id: reqId2, requestCode: 'TDR-2026-0002' })] } };
    },
    post: async (url, body) => {
      if (url === 'https://gateway.example.test/api/v1/sales/test-drives/license-images') {
        uploadCalls += 1;
        return {
          data: {
            data: {
              imageId,
              licenseImageUrl: uploadedLicenseUrl,
              contentType: 'image/jpeg',
              sizeBytes: 2048,
            },
          },
        };
      }
      if (url === `https://gateway.example.test/api/v1/sales/test-drive-requests/${reqId1}/confirm`) {
        assert.deepEqual({ ...body }, { existingAppointmentId: existingAptId });
        return {
          data: {
            data: baseReq({
              status: 'CONFIRMED',
              appointmentId: existingAptId,
              appointmentStatus: 'SCHEDULED',
              appointmentVin: vin,
            }),
          },
        };
      }
      if (url === `https://gateway.example.test/api/v1/sales/test-drive-requests/${reqId2}/confirm`) {
        confirmNewCalls += 1;
        assert.equal(body.leadId, leadId);
        assert.equal(body.vin, vin);
        assert.equal(body.licenseImageUrl, uploadedLicenseUrl);
        if (confirmNewCalls === 1) {
          throw new MockApiRequestError('Slot conflict', 409, 'TEST_DRIVE_SLOT_CONFLICT');
        }
        return {
          data: {
            data: baseReq({
              id: reqId2,
              requestCode: 'TDR-2026-0002',
              status: 'CONFIRMED',
              appointmentId: createdAptId,
              appointmentStatus: 'SCHEDULED',
              appointmentVin: vin,
            }),
          },
        };
      }
      if (url === `https://gateway.example.test/api/v1/sales/test-drive-requests/${reqId2}/reject`) {
        assert.deepEqual({ ...body }, { reason: 'Khung giờ đã kín lịch' });
        return {
          data: {
            data: baseReq({
              id: reqId2,
              requestCode: 'TDR-2026-0002',
              status: 'REJECTED',
              rejectionReason: 'Khung giờ đã kín lịch',
            }),
          },
        };
      }
      assert.fail(`Unexpected POST ${url}`);
    },
  });

  // 1. List requests
  const list = await salesMod.salesService.listTestDriveRequests();
  assert.equal(list.length, 2);
  assert.equal(list[0].requestCode, 'TDR-2026-0001');
  assert.equal(list[0].trimName, 'Camry 2.5Q');

  // 2. Confirm via EXISTING appointment
  const linked = await salesMod.salesService.confirmTestDriveRequest(reqId1, {
    mode: 'EXISTING',
    existingAppointmentId: existingAptId,
  });
  assert.equal(linked.status, 'CONFIRMED');
  assert.equal(linked.appointmentId, existingAptId);

  // 3. Confirm via NEW appointment -> first attempt fails 409 after upload, retry reuses uploaded URL
  let rememberedUrl;
  const photo = { uri: 'file:///tmp/license.jpg', mimeType: 'image/jpeg', fileSize: 2048 };
  await assert.rejects(
    salesMod.salesService.confirmTestDriveRequest(reqId2, {
      mode: 'NEW',
      leadId,
      vin,
      appointmentDate: futureDate,
      photo,
      rememberUpload: (u) => { rememberedUrl = u; },
    }),
    (err) => {
      assert.match(salesMod.formatTestDriveRequestError(err), /trùng/i);
      return true;
    },
  );
  assert.equal(uploadCalls, 1);
  assert.equal(rememberedUrl, uploadedLicenseUrl);

  const created = await salesMod.salesService.confirmTestDriveRequest(reqId2, {
    mode: 'NEW',
    leadId,
    vin,
    appointmentDate: futureDate,
    photo,
    uploadedUrl: rememberedUrl,
  });
  assert.equal(uploadCalls, 1); // Did NOT re-upload!
  assert.equal(created.status, 'CONFIRMED');
  assert.equal(created.appointmentId, createdAptId);

  // 4. Reject with validation & trimmed reason
  await assert.rejects(
    salesMod.salesService.rejectTestDriveRequest(reqId2, '   '),
    /lý do từ chối/i,
  );
  const rejected = await salesMod.salesService.rejectTestDriveRequest(reqId2, '  Khung giờ đã kín lịch  ');
  assert.equal(rejected.status, 'REJECTED');
  assert.equal(rejected.rejectionReason, 'Khung giờ đã kín lịch');
});

test('axiosClient retries once via Identity /refresh on 401 without wiping SecureStore and preserves Identity error messages', async () => {
  const env = { EXPO_PUBLIC_API_BASE_URL: 'https://gateway.example.test/api/v1' };
  const store = new Map();
  const secureStore = {
    getItemAsync: async (k) => store.get(k) ?? null,
    setItemAsync: async (k, v) => { store.set(k, v); },
    deleteItemAsync: async (k) => { store.delete(k); },
  };
  let leadsAttempt = 0;
  let refreshCount = 0;
  let unauthorizedCount = 0;
  const { axiosClient, identitySession, registerAuthSessionCallbacks, BIOMETRIC_ENROLLMENT_KEY } =
    loadAxiosModule(async (config) => {
      if (config.url.endsWith('/login')) {
        const body = JSON.parse(config.data);
        if (body.identifier === 'locked.user') {
          const err = new Error('Locked');
          err.isAxiosError = true;
          err.config = config;
          err.response = { status: 403, data: { code: 'ACCOUNT_LOCKED', message: 'Tài khoản đã bị tạm khóa.' } };
          throw err;
        }
        return {
          config,
          status: 200,
          data: {
            data: {
              accessToken: 'jwt-stale-rsa',
              refreshToken: 'refresh-v1',
              expiresIn: 3600,
              tokenType: 'Bearer',
              user: { id: staffId, username: 'sales.staff01', roles: ['CAR_SALES_STAFF'] },
            },
          },
        };
      }
      if (config.url.endsWith('/refresh')) {
        refreshCount += 1;
        return {
          config,
          status: 200,
          data: {
            data: {
              accessToken: 'jwt-fresh-rsa',
              refreshToken: 'refresh-v2',
              expiresIn: 3600,
              tokenType: 'Bearer',
              user: { id: staffId, username: 'sales.staff01', roles: ['CAR_SALES_STAFF'] },
            },
          },
        };
      }
      if (config.url.endsWith('/sales/leads')) {
        leadsAttempt += 1;
        if (leadsAttempt === 1) {
          assert.equal(config.headers.Authorization, 'Bearer jwt-stale-rsa');
          const err = new Error('Unauthorized');
          err.isAxiosError = true;
          err.config = config;
          err.response = { status: 401, data: { message: 'Invalid signature after key rotation' } };
          throw err;
        }
        assert.equal(config.headers.Authorization, 'Bearer jwt-fresh-rsa');
        return { config, status: 200, data: { data: [{ id: leadId }] } };
      }
      return { config, status: 200, data: {} };
    }, env, { platform: 'android', secureStore });

  registerAuthSessionCallbacks({
    onUnauthorized: () => { unauthorizedCount += 1; },
  });

  // Specific server message + code preserved on Identity login error
  await assert.rejects(
    identitySession.signIn('locked.user', 'pass', ['CAR_SALES_STAFF']),
    (err) => {
      assert.equal(err.status, 403);
      assert.equal(err.code, 'ACCOUNT_LOCKED');
      assert.match(err.message, /tạm khóa/i);
      return true;
    },
  );

  await identitySession.signIn('sales.staff01', 'MekongAuto@2026', ['CAR_SALES_STAFF']);
  store.set(BIOMETRIC_ENROLLMENT_KEY, JSON.stringify({ role: 'CAR_SALES_STAFF', userId: staffId }));

  // First 401 triggers 1 refresh and succeeds transparently without wiping SecureStore or biometric enrollment
  const res = await axiosClient.get('/sales/leads');
  assert.equal(res.data.data[0].id, leadId);
  assert.equal(refreshCount, 1);
  assert.equal(leadsAttempt, 2);
  assert.equal(unauthorizedCount, 0);
  assert.equal(await identitySession.hasPersistedSession('CAR_SALES_STAFF', staffId), true);
  assert.ok(store.has(BIOMETRIC_ENROLLMENT_KEY));
});

test('supports PR #252 quotation revisionNote/rejectionReason mapping and PATCH draft updates', async () => {
  const quoteId = '44444444-4444-4444-8444-444444444499';
  const patchCalls = [];
  const salesMod = loadSalesModule({
    get: async (url) => {
      assert.equal(url, '/sales/quotations');
      return {
        data: {
          data: [
            {
              id: quoteId,
              quotationCode: 'QT-2026-0901',
              leadId,
              variantId: 12,
              salesStaffId: staffId,
              basePrice: 860000000,
              discountAmount: 25000000,
              accessoriesAmount: 0,
              registrationFeeEstimated: 86000000,
              insuranceEstimated: 12000000,
              totalAmount: 933000000,
              requiresManagerApproval: true,
              approvalStatus: 'DRAFT',
              revisionNote: '  Giảm chiết khấu xuống tối đa 15 triệu  ',
              rejectionReason: null,
              createdAt: '2026-12-30T08:00:00Z',
            },
            {
              id: '44444444-4444-4444-8444-444444444498',
              quotationCode: 'QT-2026-0900',
              leadId,
              variantId: 12,
              salesStaffId: staffId,
              basePrice: 860000000,
              discountAmount: 50000000,
              accessoriesAmount: 0,
              registrationFeeEstimated: 86000000,
              insuranceEstimated: 12000000,
              totalAmount: 908000000,
              requiresManagerApproval: true,
              approvalStatus: 'REJECTED',
              revisionNote: null,
              rejectionReason: 'Vượt biên độ duyệt quý 4',
              createdAt: '2026-12-29T08:00:00Z',
            },
          ],
        },
      };
    },
    patch: async (url, body) => {
      patchCalls.push([url, { ...body }]);
      assert.equal(url, `/sales/quotations/${quoteId}`);
      assert.deepEqual({ ...body }, {
        discountAmount: 15000000,
        insuranceEstimated: 10000000,
      });
      return {
        data: {
          data: {
            id: quoteId,
            quotationCode: 'QT-2026-0901',
            leadId,
            variantId: 12,
            salesStaffId: staffId,
            basePrice: 860000000,
            discountAmount: 15000000,
            accessoriesAmount: 0,
            registrationFeeEstimated: 86000000,
            insuranceEstimated: 10000000,
            totalAmount: 941000000,
            requiresManagerApproval: true,
            approvalStatus: 'DRAFT',
            revisionNote: 'Giảm chiết khấu xuống tối đa 15 triệu',
            rejectionReason: null,
            createdAt: '2026-12-30T08:00:00Z',
          },
        },
      };
    },
  });

  const [reviseQuote, rejectedQuote] = await salesMod.salesService.getRecentQuotations();
  assert.equal(reviseQuote.revision_note, 'Giảm chiết khấu xuống tối đa 15 triệu');
  assert.equal(reviseQuote.rejection_reason, null);
  assert.equal(rejectedQuote.rejection_reason, 'Vượt biên độ duyệt quý 4');
  assert.equal(rejectedQuote.revision_note, null);

  await assert.rejects(salesMod.salesService.updateQuotation(quoteId, {}), /thay đổi/i);
  await assert.rejects(
    salesMod.salesService.updateQuotation(quoteId, { base_price: 500000000, discount_amount: 600000000 }),
    /vượt quá giá niêm yết/i,
  );
  const patched = await salesMod.salesService.updateQuotation(quoteId, {
    discount_amount: 15000000,
    insurance_estimated: 10000000,
  });
  assert.equal(patchCalls.length, 1);
  assert.equal(patched.discount_amount, 15000000);
  assert.equal(patched.total_amount, 941000000);
  assert.equal(patched.requires_manager_approval, true);
  assert.equal(patched.revision_note, 'Giảm chiết khấu xuống tối đa 15 triệu');
});

test('normalizes image/jpg & parameterized MIME types, maps real Sales error codes, paginates leads, passes customerId, and parses promotion terms', async () => {
  const leadPageCalls = [];
  const createdBodies = [];
  const uploadedParts = [];
  class NativeForm {
    append(...args) { uploadedParts.push(args); }
  }
  const jpegHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16]).buffer;

  const salesMod = loadSalesModule({
    baseUrl: salesBaseUrl,
    platform: 'ios',
    formData: NativeForm,
    get: async (url, options) => {
      if (url === salesBaseUrl + '/sales/leads') {
        leadPageCalls.push({ ...options.params });
        if (options.params.page === 1) {
          return {
            data: {
              data: [
                { id: leadId, status: 'NEW', source: 'SHOWROOM_DIRECT', score: 90, temperature: 'HOT', aiScoringStatus: 'SCORED' },
              ],
              meta: { page: 1, pageSize: 100, total: 2, totalPages: 2 },
            },
          };
        }
        return {
          data: {
            data: [
              { id: leadId, status: 'NEW', source: 'SHOWROOM_DIRECT', score: 90, temperature: 'HOT', aiScoringStatus: 'SCORED' },
              { id: '11111111-1111-4111-8111-111111111199', status: 'NEW', source: 'WEB_PORTAL', score: 0, temperature: null, aiScoringStatus: 'INSUFFICIENT_DATA' },
            ],
            meta: { page: 2, pageSize: 100, total: 2, totalPages: 2 },
          },
        };
      }
      if (url === salesBaseUrl + '/sales/promotions') {
        return {
          data: {
            data: [
              {
                id: licenseId,
                promotionCode: 'CAMRY-Q4',
                promotionName: 'Ưu đãi Camry 5%',
                discountType: 'PERCENT',
                discountValue: 5,
                terms: {
                  schema_version: 1,
                  applicable_variants: [12, 13],
                  applicable_models: ['CAMRY'],
                  max_discount: 35000000,
                },
              },
            ],
            meta: { page: 1, totalPages: 1 },
          },
        };
      }
      if (url === licenseUrl) {
        return { data: jpegHeader, headers: { 'content-type': 'image/jpeg; charset=binary' } };
      }
      assert.fail(`Unexpected GET ${url}`);
    },
    post: async (url, body) => {
      if (url === salesBaseUrl + licenseRoute) {
        return {
          data: {
            data: {
              imageId: licenseId,
              licenseImageUrl: licenseUrl,
              contentType: 'image/jpg',
              sizeBytes: 6,
            },
          },
        };
      }
      if (url === salesBaseUrl + '/sales/leads') {
        createdBodies.push({ ...body });
        return {
          data: {
            data: {
              id: '11111111-1111-4111-8111-111111111188',
              customerId,
              contactFullName: body.contactFullName,
              contactPhone: body.contactPhone,
              interestedModelId: body.interestedModelId,
              source: body.source,
              status: 'NEW',
            },
          },
        };
      }
      assert.fail(`Unexpected POST ${url}`);
    },
  });

  // 1. Multi-page leads pagination fetches page 2 and deduplicates IDs
  const allLeads = await salesMod.salesService.getAssignedLeads();
  assert.equal(leadPageCalls.length, 2);
  assert.equal(leadPageCalls[0].pageSize, 100);
  assert.equal(allLeads.length, 2);
  assert.equal(allLeads[1].lead_id, '11111111-1111-4111-8111-111111111199');

  // 2. createLead forwards customerId and rejects budget == 1e13
  await assert.rejects(
    salesMod.salesService.createLead({
      contactFullName: 'Nguyễn A',
      contactPhone: '0909123456',
      interestedModelId: 4,
      source: 'SHOWROOM_DIRECT',
      budgetMax: 1e13,
    }),
    /Ngân sách tối đa/i,
  );
  const linkedLead = await salesMod.salesService.createLead({
    customerId,
    contactFullName: 'Nguyễn Liên Kết',
    contactPhone: '0909123456',
    interestedModelId: 4,
    source: 'SHOWROOM_DIRECT',
  });
  assert.equal(createdBodies[0].customerId, customerId);
  assert.equal(linkedLead.customer_id, customerId);
  assert.equal(linkedLead.is_converted_customer, true);

  // 3. License MIME normalization accepts image/jpg and strips ;charset
  const uploaded = await salesMod.salesService.uploadTestDriveLicense(leadId, {
    uri: 'file:///photo.jpg',
    mimeType: 'IMAGE/JPG; charset=utf-8',
  });
  assert.equal(uploaded, licenseUrl);
  assert.equal(uploadedParts[0][1].type, 'image/jpeg');
  const dataUri = await salesMod.salesService.getTestDriveLicense(leadId, licenseId);
  assert.ok(dataUri.startsWith('data:image/jpeg;base64,'));

  // 4. Promotion terms parsed & variant applicability helper works
  const promoPage = await salesMod.salesService.getActivePromotions(1);
  assert.equal(promoPage.items[0].terms?.maxDiscount, 35000000);
  assert.deepEqual(Array.from(promoPage.items[0].terms?.applicableVariants ?? []), [12, 13]);
  assert.equal(salesMod.isPromotionApplicableToVariant(promoPage.items[0], 12), true);
  assert.equal(salesMod.isPromotionApplicableToVariant(promoPage.items[0], 99), false);

  // 5. Centralized Sales error mapping covers real backend codes & strips generic English fallback
  assert.match(
    salesMod.formatTestDriveRequestError(new MockApiRequestError('Test drive request could not be completed', 409, 'TEST_DRIVE_CONFLICT')),
    /trùng/i,
  );
  assert.match(
    salesMod.formatTestDriveRequestError(new MockApiRequestError('Test drive request could not be completed', 422, 'VEHICLE_NOT_AVAILABLE_FOR_TEST_DRIVE')),
    /PDI|sẵn sàng/i,
  );
  assert.match(
    salesMod.formatSalesError(new MockApiRequestError('Quotation request could not be completed', 422, 'QUOTATION_PROMOTION_LOCKED')),
    /gỡ khuyến mãi/i,
  );
  assert.match(
    salesMod.formatSalesError(new MockApiRequestError('Quotation request could not be completed', 422, 'UNKNOWN_CODE'), 'Lỗi dự phòng tiếng Việt'),
    /Lỗi dự phòng tiếng Việt/,
  );
  // Generic 404 without FEATURE_REALIGNING_IN_PROGRESS must NOT falsely claim feature is disabled
  const notFoundMsg = salesMod.formatTestDriveRequestError(new MockApiRequestError('Not found', 404));
  assert.doesNotMatch(notFoundMsg, /chưa bật/i);
  const featureOffMsg = salesMod.formatTestDriveRequestError(
    new MockApiRequestError('Disabled', 503, 'FEATURE_REALIGNING_IN_PROGRESS'),
  );
  assert.match(featureOffMsg, /chưa được bật/i);
});

test('Gói 3: aligns Sales demo inventory/leads with seeded Toyota models & WMI VINs and enforces Toyota WMI on live test drives', async () => {
  const wmiPattern = /^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$/;
  const demo = loadSales({ mock: true });
  const demoInventory = await demo.getVehicleInventory();
  const demoLeads = await demo.getAssignedLeads();
  assert.ok(demoInventory.length >= 4);
  for (const car of demoInventory) {
    assert.match(car.vin, wmiPattern);
    assert.ok(car.variant_id >= 1 && car.variant_id <= 32);
    assert.match(car.model_name ?? '', /^Toyota\s+/);
  }
  for (const lead of demoLeads) {
    assert.ok(lead.interested_model_id >= 1 && lead.interested_model_id <= 8);
    assert.match(lead.interested_model_name ?? '', /^Toyota\s+/);
  }

  // Live createTestDrive enforces Toyota WMI matching TestDriveFields.java
  const live = loadSales();
  await assert.rejects(
    live.createTestDrive({ ...appointmentDraft, vehicle_inventory_id: 'VN1DEMO2026TEST01' }),
    /VIN Toyota/i,
  );
});
