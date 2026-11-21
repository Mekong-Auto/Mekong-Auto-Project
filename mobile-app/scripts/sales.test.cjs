const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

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
      leadId, customerId, vehicleInventoryId: vin, appointmentDate: '2096-02-29T02:30:00.000Z',
      licenseImageUrl: appointmentDraft.license_image_url,
    });
    return { data: { data: {
      ...body, appointmentId: 'td-server', salesStaffId: staffId,
      appointmentDate: '2096-02-29T02:45:00Z', status: 'SCHEDULED',
    } } };
  } });
  const appointment = await sales.createTestDrive(appointmentDraft);
  assert.equal(appointment.appointment_id, 'td-server');
  assert.equal(appointment.appointment_date, '2096-02-29T02:45:00Z');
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
      { leadId, customerName: 'Khách demo', leadStatus: 'NEW', source: 'WEB_PORTAL' },
      { leadId: customerId, aiScore: 85, aiClassification: 'HOT', leadStatus: 'CONTACTED' },
    ], meta: { totalElements: 2 } } };
  } });
  const [scored, unscored] = await sales.getAssignedLeads();
  assert.equal(scored.ai_score, 85);
  assert.equal(unscored.lead_id, leadId);
  assert.equal(unscored.ai_score, null);
  assert.equal(unscored.ai_classification, null);
});

test('maps quotation inputs and uses the totals and approval returned by Sales', async () => {
  const sales = loadSales({ post: async (url, body) => {
    assert.equal(url, '/sales/quotations');
    assert.deepEqual({ ...body }, { leadId, variantId: 12, discountAmount: 25000000 });
    return { data: { data: {
      ...body, quotationId: 'qt-server', quotationCode: 'QT-SERVER-01', salesStaffId: staffId,
      basePrice: 800000000, registrationFeeEstimated: 60000000, insuranceEstimated: 10000000,
      totalAmount: 845000000, requiresManagerApproval: false, approvalStatus: 'APPROVED',
    } } };
  } });
  const created = await sales.submitQuickQuote(quoteDraft);
  assert.equal(created.quotation_code, 'QT-SERVER-01');
  assert.equal(created.total_amount, 845000000);
  assert.equal(created.requires_manager_approval, false);
  assert.equal(created.approval_status, 'APPROVED');
  await assert.rejects(sales.submitQuickQuote({ ...quoteDraft, discount_amount: -1 }), /chiết khấu/i);
  await assert.rejects(sales.submitQuickQuote({ ...quoteDraft, discount_amount: 800000001 }), /chiết khấu/i);
});
