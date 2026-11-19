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

function loadService(respond, {
  formData = FormData, host = 'localhost', baseURL = `http://${host}:8084/api/v1`,
} = {}) {
  return loadWorkshopModule('workshopIntakeService', {
    URL,
    Blob,
    FormData: formData,
    __DEV__: true,
    process: { env: {
      EXPO_PUBLIC_USE_WORKSHOP_INTAKE_API: 'true',
      EXPO_PUBLIC_WORKSHOP_SERVICE_URL: baseURL,
      EXPO_PUBLIC_WORKSHOP_ADVISOR_ID: advisorId,
      EXPO_PUBLIC_WORKSHOP_FOREMAN_ID: foremanId,
    } },
    require: (name) => {
      assert.equal(name, 'axios');
      if (!respond) return axios;
      return {
        create: () => ({ request: async (config) => ({ data: await respond(config) }) }),
        isAxiosError: (error) => error?.isAxiosError === true,
      };
    },
  }).workshopIntakeService;
}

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

  const fortunerVin = 'RL4BZ3CDX00000002';
  assert.equal((await workshopService.getVehicleByVin(fortunerVin)).model, 'Fortuner');
  assert.equal(await workshopService.checkRecallByVin(fortunerVin), null);
  await assert.rejects(workshopService.getVehicleByVin('RL4BZ3CDX00000000'), /dữ liệu demo/i);
});

test('authenticates Workshop and maps VIN and recall responses', async () => {
  const service = loadService(({ url, auth }) => {
    assert.equal(auth.username, 'advisor');
    assert.equal(auth.password, 'dev-password');
    switch (url) {
      case '/services/service-bays': return [];
      case `/services/vehicles/${vin}`:
        return { vin, brand: 'Toyota', model: 'Vios', licensePlate: '51A-TEST01', productionYear: 2026, currentMileage: 15000 };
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
