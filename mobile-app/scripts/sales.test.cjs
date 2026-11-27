const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');
const axios = require('axios');

function loadAxiosClient(adapter) {
  const filename = join(__dirname, '../src/services/axiosClient.ts');
  const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports,
    process: { env: {} },
    require: (name) => {
      if (name === 'react-native') return { Platform: { OS: 'web' } };
      if (name === 'expo-secure-store') return {};
      assert.equal(name, 'axios');
      return { create: (config) => axios.create({ ...config, adapter }) };
    },
  }, { filename });
  return exports.axiosClient;
}

function loadSales({
  mock = false,
  get = () => assert.fail('Unexpected GET'),
  post = () => assert.fail('Unexpected POST'),
  storage = new Map(),
  platform = 'web',
  fileSystem = {},
} = {}) {
  const axiosClient = { get, post };
  function load(relativePath) {
    const filename = join(__dirname, '../src', relativePath);
    const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    });
    const exports = {};
    runInNewContext(outputText, {
      exports,
      URL,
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
        return { axiosClient, USE_MOCK_API: mock, resolveServiceUrl: (_, path) => path };
      },
    }, { filename });
    return exports;
  }
  return load('services/salesService.ts').salesService;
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
const quoteDraft = {
  lead_id: leadId, variant_id: 12, sales_staff_id: staffId,
  base_price: 800000000, discount_amount: 25000000, registration_fee_estimated: 80000000,
  insurance_estimated: 12000000, total_amount: 867000000,
  requires_manager_approval: true, approval_status: 'PENDING',
};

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

test('reads the paged lead envelope and keeps unscored leads unclassified', async () => {
  const sales = loadSales({ get: async (url, { params }) => {
    assert.equal(url, '/sales/leads');
    assert.equal(params.sort, 'aiScore,desc');
    return { data: { data: [
      { id: leadId, customer: null, score: null, temperature: null, status: 'NEW', source: 'WEB_PORTAL' },
      {
        id: 'lead-scored', customerId, customer: { id: customerId, fullName: 'Khách A', phone: '0900000000' },
        score: 85, temperature: 'HOT', status: 'CONTACTED', source: 'REFERRAL',
      },
    ], meta: { page: 1, pageSize: 20, total: 2, totalPages: 1 } } };
  } });
  const [scored, unscored] = await sales.getAssignedLeads();
  assert.equal(scored.ai_score, 85);
  assert.equal(scored.lead_id, 'lead-scored');
  assert.equal(scored.lead_status, 'CONTACTED');
  assert.equal(scored.ai_classification, 'HOT');
  assert.equal(scored.customer_id, customerId);
  assert.equal(scored.customer_name, 'Khách A');
  assert.equal(scored.customer_phone, '0900000000');
  assert.equal(scored.source, 'REFERRAL');
  assert.equal(unscored.lead_id, leadId);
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
    }] } };
  } });
  const [record] = await sales.getRecentTestDrives();
  assert.equal(record.appointment_id, 'td-server');
  assert.equal(record.customer_name, 'Khách đặt lịch');
  assert.equal(record.vehicle_inventory_id, vin);
  assert.equal(record.appointment_date, appointmentDate);
  assert.equal(record.status, 'COMPLETED');
  assert.equal(record.feedback_notes, 'Đã lái thử');
  assert.equal(record.has_license_image, true);
  assert.equal(record.license_image_url, undefined);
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
  const client = loadAxiosClient(async (config) => {
    throw new axios.AxiosError('Conflict', 'ERR_BAD_REQUEST', config, undefined, {
      status: 409, data: { code: 'VIN_ALREADY_RESERVED', message: 'VIN reservation request could not be completed' },
    });
  });
  await assert.rejects(client.post('/sales/vin-reservations', {}), {
    status: 409, code: 'VIN_ALREADY_RESERVED', message: 'VIN reservation request could not be completed',
  });
});

test('looks up an incoming VIN from fresh inventory for the same variant', async () => {
  const alternateVin = 'RL4BZ3CDX00000005';
  let requests = 0;
  const sales = loadSales({
    get: async (url) => {
      requests++;
      assert.equal(url, '/vehicles/inventory');
      return { data: [
        { vin, variant_id: 12, status: 'INCOMING' },
        { vin: 'RL4BZ3CDX00000002', variant_id: 13, status: 'INCOMING' },
        { vin: 'RL4BZ3CDX00000003', variant_id: 12, status: 'HOLD' },
        { vin: 'RKL-DEMO', variant_id: 12, status: 'INCOMING' },
        { vin: 'RL4BZ3CDX00000004', variant_id: 12, status: 'INCOMING' },
        { vin: alternateVin, variant_id: 12, status: 'INCOMING' },
      ] };
    },
  });
  const exclude = ['RL4BZ3CDX00000004'];
  assert.equal((await sales.findIncomingVinAlternative(vin, 12, exclude))?.vin, alternateVin);
  assert.equal(await sales.findIncomingVinAlternative(vin, 12, [...exclude, alternateVin]), undefined);
  assert.equal(requests, 2);
});
