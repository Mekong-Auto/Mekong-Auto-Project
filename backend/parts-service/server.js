/**
 * Mekong Auto - Parts Service Mock Backend
 * Chạy trên cổng 8085 để phục vụ 6.000 phụ tùng cho Customer Portal & Staff Portal
 * Đáp ứng đầy đủ chuẩn API RESTful của Spring Boot:
 *  - GET    /api/v1/parts?keyword=&status=&page=0&size=20&sort=partNumber,asc
 *  - GET    /api/v1/parts/:id
 *  - POST   /api/v1/parts
 *  - PUT    /api/v1/parts/:id
 *  - DELETE /api/v1/parts/:id
 *  - PATCH  /api/v1/parts/:id/status
 *  - GET    /api/v1/parts/code/:partNumber
 *  - GET    /api/v1/parts/inventory
 *  - GET    /api/v1/parts/inventory/low-stock
 *  - GET    /api/v1/parts/health
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const crypto = require('crypto');

const PORT = process.env.PORT || 8085;

// Đường dẫn file dữ liệu 6.000 phụ tùng
const DATA_PATH = path.resolve(__dirname, '../../frontend/apps/staff-portal/src/data/parts-6000.json');
const OVERRIDES_PATH = path.resolve(__dirname, 'overrides.json');

let partsData = [];

try {
  const raw = fs.readFileSync(DATA_PATH, 'utf-8');
  partsData = JSON.parse(raw);
  // Đảm bảo mọi bản ghi đều có trạng thái kinh doanh mặc định là ACTIVE nếu chưa có
  for (let i = 0; i < partsData.length; i++) {
    if (!partsData[i].status) {
      partsData[i].status = 'ACTIVE';
    }
  }

  // Nạp các thay đổi đã lưu (Thêm mới, Cập nhật, Ngừng kinh doanh)
  if (fs.existsSync(OVERRIDES_PATH)) {
    try {
      const ovRaw = fs.readFileSync(OVERRIDES_PATH, 'utf-8');
      const ov = JSON.parse(ovRaw);
      if (ov.updated && typeof ov.updated === 'object') {
        for (const [id, patch] of Object.entries(ov.updated)) {
          const idx = partsData.findIndex((p) => p.partId === id);
          if (idx !== -1) {
            partsData[idx] = { ...partsData[idx], ...patch };
          }
        }
      }
      if (Array.isArray(ov.created)) {
        partsData.unshift(...ov.created);
      }
      console.log(`[parts-service] Đã khôi phục các cập nhật trạng thái từ ${OVERRIDES_PATH}`);
    } catch (e) {
      console.error('[parts-service] Lỗi đọc overrides.json:', e.message);
    }
  }

  console.log(`[parts-service] Đã tải thành công ${partsData.length} phụ tùng`);
} catch (err) {
  console.error(`[parts-service] Lỗi đọc dữ liệu phụ tùng từ ${DATA_PATH}:`, err.message);
  process.exit(1);
}

function persistState() {
  try {
    const updated = {};
    const created = [];
    for (const p of partsData) {
      if (p.isCustomCreated) {
        created.push(p);
      } else if (p.status === 'DISCONTINUED' || p.isModified) {
        updated[p.partId] = {
          partName: p.partName,
          retailPrice: p.retailPrice,
          unitCost: p.unitCost,
          unit: p.unit,
          warrantyMonths: p.warrantyMonths,
          warehouseLocation: p.warehouseLocation,
          minSafetyStock: p.minSafetyStock,
          status: p.status,
          stockStatus: p.stockStatus,
          quantityOnHand: p.quantityOnHand,
          quantityAvailable: p.quantityAvailable,
          quantityReserved: p.quantityReserved,
          isModified: p.isModified,
        };
      }
    }
    fs.writeFileSync(OVERRIDES_PATH, JSON.stringify({ created, updated }, null, 2), 'utf-8');
  } catch (e) {
    console.error('[parts-service] Lỗi ghi overrides.json:', e.message);
  }
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function sendJson(res, statusCode, body) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body, null, 2));
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      // Giới hạn payload 5MB
      if (raw.length > 5 * 1024 * 1024) {
        reject(new Error('Payload quá lớn (Vượt quá 5MB)'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) {
        return resolve({});
      }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error('Định dạng JSON trong Body không hợp lệ: ' + err.message));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

const server = http.createServer(async (req, res) => {
  // CORS Preflight
  if (req.method === 'OPTIONS') {
    setCorsHeaders(res);
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname || '';
  const query = parsedUrl.query;

  // 1. Health check: GET /api/v1/parts/health
  if (pathname === '/api/v1/parts/health' || pathname === '/health') {
    return sendJson(res, 200, {
      success: true,
      message: 'Mekong Parts Service is running healthy',
      data: {
        status: 'UP',
        service: 'parts-service',
        totalParts: partsData.length,
        port: PORT,
      },
      timestamp: new Date().toISOString(),
    });
  }

  // 2. Tra cứu chi tiết theo mã phụ tùng: GET /api/v1/parts/code/:partNumber
  const codePrefix = '/api/v1/parts/code/';
  if (pathname.startsWith(codePrefix) && req.method === 'GET') {
    const partNumber = decodeURIComponent(pathname.slice(codePrefix.length)).trim().toLowerCase();
    const part = partsData.find((p) => (p.partNumber || '').toLowerCase() === partNumber);

    if (part) {
      return sendJson(res, 200, {
        success: true,
        message: 'Tra cứu phụ tùng thành công',
        data: part,
        timestamp: new Date().toISOString(),
      });
    }

    return sendJson(res, 404, {
      success: false,
      message: `Không tìm thấy phụ tùng với mã: ${partNumber}`,
      data: null,
      timestamp: new Date().toISOString(),
    });
  }

  // 3. API Cảnh báo tồn thấp / Sắp hết hàng: GET /api/v1/parts/inventory/low-stock
  if (pathname === '/api/v1/parts/inventory/low-stock' && req.method === 'GET') {
    const rawKeyword = (query.keyword || '').toString().trim().toLowerCase();
    const location = (query.location || '').toString().trim().toUpperCase();
    const page = Math.max(0, parseInt(query.page || '0', 10) || 0);
    const size = Math.min(100, Math.max(1, parseInt(query.size || '20', 10) || 20));
    const sortParam = (query.sort || 'quantityAvailable,asc').toString();

    // Lọc các món có quantityAvailable <= minSafetyStock
    let filtered = partsData.filter((item) => (item.quantityAvailable ?? 0) <= (item.minSafetyStock ?? 10));

    if (location) {
      filtered = filtered.filter((item) => (item.warehouseLocation || '').toUpperCase().includes(location));
    }

    if (rawKeyword) {
      const tokens = rawKeyword.split(/\s+/).filter(Boolean);
      filtered = filtered.filter((item) => {
        const cleanName = (item.partName || '').replace(/[\[\]]/g, ' ').toLowerCase();
        const num = (item.partNumber || '').toLowerCase();
        const text = `${num} ${cleanName}`;
        return tokens.every((tok) => text.includes(tok));
      });
    }

    // Sắp xếp
    const [sortField = 'quantityAvailable', sortDir = 'asc'] = sortParam.split(',');
    const isDesc = sortDir.toLowerCase() === 'desc';

    filtered = [...filtered].sort((a, b) => {
      let valA = a[sortField];
      let valB = b[sortField];
      if (valA === undefined || valA === null) valA = '';
      if (valB === undefined || valB === null) valB = '';
      if (typeof valA === 'number' && typeof valB === 'number') {
        return isDesc ? valB - valA : valA - valB;
      }
      const cmp = String(valA).localeCompare(String(valB), 'vi', { sensitivity: 'base' });
      return isDesc ? -cmp : cmp;
    });

    const totalElements = filtered.length;
    const totalPages = Math.ceil(totalElements / size) || 1;
    const startIndex = page * size;
    const pageContent = filtered.slice(startIndex, startIndex + size);

    return sendJson(res, 200, {
      success: true,
      message: 'Lấy danh sách cảnh báo tồn kho thành công',
      data: {
        content: pageContent,
        page,
        size,
        totalElements,
        totalPages,
        first: page === 0,
        last: page >= totalPages - 1,
      },
      timestamp: new Date().toISOString(),
    });
  }

  // 4. API Quản lý tồn kho thực tế: GET /api/v1/parts/inventory
  if (pathname === '/api/v1/parts/inventory' && req.method === 'GET') {
    const rawKeyword = (query.keyword || '').toString().trim().toLowerCase();
    const location = (query.location || '').toString().trim().toUpperCase();
    const status = (query.status || '').toString().trim().toUpperCase();
    const page = Math.max(0, parseInt(query.page || '0', 10) || 0);
    const size = Math.min(100, Math.max(1, parseInt(query.size || '20', 10) || 20));
    const sortParam = (query.sort || 'partNumber,asc').toString();

    let filtered = partsData;

    if (status) {
      filtered = filtered.filter((item) => (item.stockStatus || '').toUpperCase() === status);
    }

    if (location) {
      filtered = filtered.filter((item) => (item.warehouseLocation || '').toUpperCase().includes(location));
    }

    if (rawKeyword) {
      const tokens = rawKeyword.split(/\s+/).filter(Boolean);
      filtered = filtered.filter((item) => {
        const cleanName = (item.partName || '').replace(/[\[\]]/g, ' ').toLowerCase();
        const num = (item.partNumber || '').toLowerCase();
        const text = `${num} ${cleanName}`;
        return tokens.every((tok) => text.includes(tok));
      });
    }

    // Sắp xếp
    const [sortField = 'partNumber', sortDir = 'asc'] = sortParam.split(',');
    const isDesc = sortDir.toLowerCase() === 'desc';

    filtered = [...filtered].sort((a, b) => {
      let valA = a[sortField];
      let valB = b[sortField];
      if (valA === undefined || valA === null) valA = '';
      if (valB === undefined || valB === null) valB = '';
      if (typeof valA === 'number' && typeof valB === 'number') {
        return isDesc ? valB - valA : valA - valB;
      }
      const cmp = String(valA).localeCompare(String(valB), 'vi', { sensitivity: 'base' });
      return isDesc ? -cmp : cmp;
    });

    const totalElements = filtered.length;
    const totalPages = Math.ceil(totalElements / size) || 1;
    const startIndex = page * size;
    const pageContent = filtered.slice(startIndex, startIndex + size);

    return sendJson(res, 200, {
      success: true,
      message: 'Tra cứu tồn kho thành công',
      data: {
        content: pageContent,
        page,
        size,
        totalElements,
        totalPages,
        first: page === 0,
        last: page >= totalPages - 1,
      },
      timestamp: new Date().toISOString(),
    });
  }

  // 5. Cập nhật trạng thái kinh doanh: PATCH /api/v1/parts/:id/status
  const statusMatch = pathname.match(/^\/api\/v1\/parts\/([a-zA-Z0-9_-]+)\/status$/);
  if (statusMatch && req.method === 'PATCH') {
    const id = statusMatch[1];
    const idx = partsData.findIndex((p) => p.partId === id);
    if (idx === -1) {
      return sendJson(res, 404, {
        success: false,
        message: `Không tìm thấy phụ tùng với ID: ${id}`,
        timestamp: new Date().toISOString(),
      });
    }

    try {
      const body = await parseJsonBody(req);
      const newStatus = (body.status || 'ACTIVE').toUpperCase();
      if (newStatus !== 'ACTIVE' && newStatus !== 'DISCONTINUED') {
        return sendJson(res, 400, {
          success: false,
          message: 'Trạng thái không hợp lệ. Chỉ chấp nhận ACTIVE hoặc DISCONTINUED',
          timestamp: new Date().toISOString(),
        });
      }

      partsData[idx].status = newStatus;
      persistState();
      return sendJson(res, 200, {
        success: true,
        message:
          newStatus === 'DISCONTINUED'
            ? 'Đã chuyển phụ tùng sang trạng thái ngừng kinh doanh'
            : 'Đã kích hoạt kinh doanh lại phụ tùng',
        data: partsData[idx],
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      return sendJson(res, 400, {
        success: false,
        message: err.message,
        timestamp: new Date().toISOString(),
      });
    }
  }

  // 6. Thêm mới phụ tùng vào danh mục: POST /api/v1/parts
  if (pathname === '/api/v1/parts' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);

      // Validation
      const partNumber = (body.partNumber || '').trim().toUpperCase();
      const partName = (body.partName || '').trim();
      const unit = (body.unit || '').trim();
      const unitCost = Number(body.unitCost);
      const retailPrice = Number(body.retailPrice);
      const warrantyMonths = parseInt(body.warrantyMonths, 10) || 0;
      const minSafetyStock = parseInt(body.minSafetyStock, 10) || 10;
      const warehouseLocation = (body.warehouseLocation || 'KHO-A-01-K1').trim().toUpperCase();
      const initialQuantity = Math.max(0, parseInt(body.initialQuantity, 10) || 0);

      if (!partNumber) {
        return sendJson(res, 400, {
          success: false,
          message: 'Mã phụ tùng (partNumber) không được để trống',
          timestamp: new Date().toISOString(),
        });
      }

      if (!partName) {
        return sendJson(res, 400, {
          success: false,
          message: 'Tên phụ tùng (partName) không được để trống',
          timestamp: new Date().toISOString(),
        });
      }

      if (!unit) {
        return sendJson(res, 400, {
          success: false,
          message: 'Đơn vị tính (unit) không được để trống',
          timestamp: new Date().toISOString(),
        });
      }

      if (isNaN(unitCost) || unitCost < 0) {
        return sendJson(res, 400, {
          success: false,
          message: 'Giá vốn nhập kho (unitCost) không được âm',
          timestamp: new Date().toISOString(),
        });
      }

      if (isNaN(retailPrice) || retailPrice < 0) {
        return sendJson(res, 400, {
          success: false,
          message: 'Giá niêm yết bán lẻ (retailPrice) không được âm',
          timestamp: new Date().toISOString(),
        });
      }

      if (retailPrice < unitCost) {
        return sendJson(res, 400, {
          success: false,
          message: 'Giá niêm yết bán lẻ không được nhỏ hơn giá vốn nhập kho (retailPrice >= unitCost)',
          timestamp: new Date().toISOString(),
        });
      }

      // Kiểm tra trùng mã SKU
      const isDuplicate = partsData.some(
        (p) => (p.partNumber || '').toUpperCase() === partNumber,
      );
      if (isDuplicate) {
        return sendJson(res, 400, {
          success: false,
          message: `Mã phụ tùng "${partNumber}" đã tồn tại trong danh mục`,
          timestamp: new Date().toISOString(),
        });
      }

      const partId = crypto.randomUUID();
      const quantityOnHand = initialQuantity;
      const quantityReserved = 0;
      const quantityAvailable = initialQuantity;
      const stockStatus =
        quantityAvailable <= 0
          ? 'OUT_OF_STOCK'
          : quantityAvailable <= minSafetyStock
            ? 'LOW_STOCK'
            : 'IN_STOCK';

      const newPart = {
        partId,
        partNumber,
        partName,
        unit,
        unitCost,
        retailPrice,
        warrantyMonths,
        warehouseLocation,
        quantityOnHand,
        quantityReserved,
        quantityAvailable,
        minSafetyStock,
        stockStatus,
        status: 'ACTIVE',
        isCustomCreated: true,
      };

      partsData.unshift(newPart);
      persistState();

      return sendJson(res, 201, {
        success: true,
        message: 'Thêm mới phụ tùng vào danh mục thành công',
        data: newPart,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      return sendJson(res, 400, {
        success: false,
        message: err.message,
        timestamp: new Date().toISOString(),
      });
    }
  }

  // 7. Thao tác trên từng phụ tùng theo ID: GET / PUT / DELETE /api/v1/parts/:id
  const singlePartMatch = pathname.match(/^\/api\/v1\/parts\/([a-zA-Z0-9_-]+)$/);
  if (
    singlePartMatch &&
    singlePartMatch[1] !== 'health' &&
    singlePartMatch[1] !== 'inventory' &&
    singlePartMatch[1] !== 'code'
  ) {
    const id = singlePartMatch[1];
    const idx = partsData.findIndex((p) => p.partId === id);

    // GET /api/v1/parts/:id
    if (req.method === 'GET') {
      if (idx === -1) {
        return sendJson(res, 404, {
          success: false,
          message: `Không tìm thấy phụ tùng với ID: ${id}`,
          timestamp: new Date().toISOString(),
        });
      }
      return sendJson(res, 200, {
        success: true,
        message: 'Lấy chi tiết phụ tùng thành công',
        data: partsData[idx],
        timestamp: new Date().toISOString(),
      });
    }

    // PUT /api/v1/parts/:id — Chỉnh sửa phụ tùng
    if (req.method === 'PUT') {
      if (idx === -1) {
        return sendJson(res, 404, {
          success: false,
          message: `Không tìm thấy phụ tùng với ID: ${id}`,
          timestamp: new Date().toISOString(),
        });
      }

      try {
        const body = await parseJsonBody(req);
        const current = partsData[idx];

        const partName = body.partName !== undefined ? String(body.partName).trim() : current.partName;
        const unit = body.unit !== undefined ? String(body.unit).trim() : current.unit;
        const unitCost = body.unitCost !== undefined ? Number(body.unitCost) : current.unitCost;
        const retailPrice = body.retailPrice !== undefined ? Number(body.retailPrice) : current.retailPrice;
        const warrantyMonths =
          body.warrantyMonths !== undefined ? parseInt(body.warrantyMonths, 10) || 0 : current.warrantyMonths;
        const minSafetyStock =
          body.minSafetyStock !== undefined ? parseInt(body.minSafetyStock, 10) || 0 : current.minSafetyStock;
        const warehouseLocation =
          body.warehouseLocation !== undefined
            ? String(body.warehouseLocation).trim().toUpperCase()
            : current.warehouseLocation;
        const status = body.status !== undefined ? String(body.status).toUpperCase() : current.status;

        if (!partName) {
          return sendJson(res, 400, {
            success: false,
            message: 'Tên phụ tùng không được để trống',
            timestamp: new Date().toISOString(),
          });
        }

        if (!unit) {
          return sendJson(res, 400, {
            success: false,
            message: 'Đơn vị tính không được để trống',
            timestamp: new Date().toISOString(),
          });
        }

        if (unitCost < 0) {
          return sendJson(res, 400, {
            success: false,
            message: 'Giá vốn không được âm',
            timestamp: new Date().toISOString(),
          });
        }

        if (retailPrice < unitCost) {
          return sendJson(res, 400, {
            success: false,
            message: 'Giá niêm yết bán lẻ không được nhỏ hơn giá vốn nhập kho',
            timestamp: new Date().toISOString(),
          });
        }

        const avail = current.quantityAvailable ?? 0;
        const stockStatus =
          avail <= 0 ? 'OUT_OF_STOCK' : avail <= minSafetyStock ? 'LOW_STOCK' : 'IN_STOCK';

        partsData[idx] = {
          ...current,
          partName,
          unit,
          unitCost,
          retailPrice,
          warrantyMonths,
          minSafetyStock,
          warehouseLocation,
          stockStatus,
          status,
          isModified: true,
        };

        persistState();

        return sendJson(res, 200, {
          success: true,
          message: 'Cập nhật thông tin phụ tùng thành công',
          data: partsData[idx],
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        return sendJson(res, 400, {
          success: false,
          message: err.message,
          timestamp: new Date().toISOString(),
        });
      }
    }

    // DELETE /api/v1/parts/:id — Ngừng kinh doanh (Soft Delete)
    if (req.method === 'DELETE') {
      if (idx === -1) {
        return sendJson(res, 404, {
          success: false,
          message: `Không tìm thấy phụ tùng với ID: ${id}`,
          timestamp: new Date().toISOString(),
        });
      }

      partsData[idx].status = 'DISCONTINUED';
      persistState();

      return sendJson(res, 200, {
        success: true,
        message: `Đã ngừng kinh doanh phụ tùng [${partsData[idx].partNumber}] thành công`,
        data: partsData[idx],
        timestamp: new Date().toISOString(),
      });
    }
  }

  // 8. Lấy danh mục có phân trang, tìm kiếm & lọc trạng thái: GET /api/v1/parts
  if (pathname === '/api/v1/parts' && req.method === 'GET') {
    const rawKeyword = (query.keyword || '').toString().trim();
    const statusFilter = (query.status || '').toString().trim().toUpperCase();
    const page = Math.max(0, parseInt(query.page || '0', 10) || 0);
    const size = Math.min(100, Math.max(1, parseInt(query.size || '20', 10) || 20));
    const sortParam = (query.sort || 'partNumber,asc').toString();

    const KNOWN_MODELS = [
      'Corolla Cross',
      'Fortuner',
      'Hilux',
      'Camry',
      'Innova Cross',
      'Corolla Altis',
      'Veloz Cross',
      'Vios',
    ];

    // Lọc theo từ khóa
    let filtered = partsData;

    // Lọc theo trạng thái kinh doanh (ACTIVE | DISCONTINUED)
    if (statusFilter && statusFilter !== 'ALL') {
      filtered = filtered.filter((p) => (p.status || 'ACTIVE').toUpperCase() === statusFilter);
    }

    if (rawKeyword) {
      const rawLower = rawKeyword.toLowerCase();
      const tokens = rawLower.split(/\s+/).filter(Boolean);

      // Bước 1: Tìm kiếm chính xác - tất cả các token xuất hiện trong mã hoặc tên
      const exactMatches = filtered.filter((item) => {
        const cleanName = (item.partName || '').replace(/[\[\]]/g, ' ').toLowerCase();
        const num = (item.partNumber || '').toLowerCase();
        const text = `${num} ${cleanName}`;
        return tokens.every((token) => text.includes(token));
      });

      if (exactMatches.length > 0) {
        filtered = exactMatches;
      } else {
        // Bước 2: Tự động tương thích thông minh khi kết hợp Dòng xe + Nhóm sản phẩm
        const matchedModel = KNOWN_MODELS.find((m) => rawLower.includes(m.toLowerCase()));
        const nonModelTokens = matchedModel
          ? tokens.filter((t) => !matchedModel.toLowerCase().includes(t))
          : tokens;

        if (nonModelTokens.length > 0) {
          const categoryMatches = filtered.filter((item) => {
            const cleanName = (item.partName || '').replace(/[\[\]]/g, ' ').toLowerCase();
            const num = (item.partNumber || '').toLowerCase();
            const text = `${num} ${cleanName}`;
            return nonModelTokens.every((token) => text.includes(token));
          });

          if (categoryMatches.length > 0) {
            filtered = matchedModel
              ? categoryMatches.map((item) => ({
                  ...item,
                  partName: item.partName.replace(/^\[.*?\]/, `[${matchedModel}]`),
                }))
              : categoryMatches;
          } else {
            filtered = [];
          }
        } else if (matchedModel) {
          filtered = filtered.filter((item) => {
            const cleanName = (item.partName || '').replace(/[\[\]]/g, ' ').toLowerCase();
            return cleanName.includes(matchedModel.toLowerCase());
          });
        } else {
          filtered = [];
        }
      }
    }

    // Sắp xếp
    const [sortField = 'partNumber', sortDir = 'asc'] = sortParam.split(',');
    const isDesc = sortDir.toLowerCase() === 'desc';

    filtered = [...filtered].sort((a, b) => {
      let valA = a[sortField];
      let valB = b[sortField];

      if (valA === undefined || valA === null) valA = '';
      if (valB === undefined || valB === null) valB = '';

      if (typeof valA === 'number' && typeof valB === 'number') {
        return isDesc ? valB - valA : valA - valB;
      }

      const cmp = String(valA).localeCompare(String(valB), 'vi', { sensitivity: 'base' });
      return isDesc ? -cmp : cmp;
    });

    // Phân trang
    const totalElements = filtered.length;
    const totalPages = Math.ceil(totalElements / size) || 1;
    const startIndex = page * size;
    const pageContent = filtered.slice(startIndex, startIndex + size).map((p) => ({
      ...p,
      status: p.status || 'ACTIVE',
    }));

    return sendJson(res, 200, {
      success: true,
      message: 'Lấy danh mục phụ tùng thành công',
      data: {
        content: pageContent,
        page,
        size,
        totalElements,
        totalPages,
        first: page === 0,
        last: page >= totalPages - 1,
      },
      timestamp: new Date().toISOString(),
    });
  }

  // 404 cho các route không khớp
  return sendJson(res, 404, {
    success: false,
    message: `Không tìm thấy endpoint: ${req.method} ${pathname}`,
    timestamp: new Date().toISOString(),
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[parts-service] Server running at http://localhost:${PORT}/api/v1/parts`);
  console.log(`[parts-service] Healthcheck: http://localhost:${PORT}/api/v1/parts/health`);
});
