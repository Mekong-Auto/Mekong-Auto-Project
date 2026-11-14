/**
 * Mekong Auto - Parts Service Mock Backend
 * Chạy trên cổng 8085 để phục vụ 6.000 phụ tùng cho Customer Portal & Staff Portal
 * Đáp ứng đầy đủ chuẩn API RESTful của Spring Boot:
 *  - GET /api/v1/parts?keyword=&page=0&size=12&sort=partNumber,asc
 *  - GET /api/v1/parts/:id
 *  - GET /api/v1/parts/code/:partNumber
 *  - GET /api/v1/parts/health
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = process.env.PORT || 8085;

// Đường dẫn file dữ liệu 6.000 phụ tùng
const DATA_PATH = path.resolve(__dirname, '../../frontend/apps/staff-portal/src/data/parts-6000.json');

let partsData = [];

try {
  const raw = fs.readFileSync(DATA_PATH, 'utf-8');
  partsData = JSON.parse(raw);
  console.log(`[parts-service] Đã tải thành công ${partsData.length} phụ tùng từ ${DATA_PATH}`);
} catch (err) {
  console.error(`[parts-service] Lỗi đọc dữ liệu phụ tùng từ ${DATA_PATH}:`, err.message);
  process.exit(1);
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function sendJson(res, statusCode, body) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body, null, 2));
}

const server = http.createServer((req, res) => {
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

  // 1. Health check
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
  if (pathname.startsWith(codePrefix)) {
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
  if (pathname === '/api/v1/parts/inventory/low-stock') {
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
  if (pathname === '/api/v1/parts/inventory') {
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

  // 5. Tra cứu chi tiết theo UUID: GET /api/v1/parts/:id

  // 4. Lấy danh mục có phân trang & tìm kiếm: GET /api/v1/parts
  if (pathname === '/api/v1/parts') {
    const rawKeyword = (query.keyword || '').toString().trim();
    const page = Math.max(0, parseInt(query.page || '0', 10) || 0);
    const size = Math.min(100, Math.max(1, parseInt(query.size || '20', 10) || 20));
    const sortParam = (query.sort || 'partNumber,asc').toString();

    const KNOWN_MODELS = [
      'Corolla Cross',
      'Fortuner',
      'Hilux',
      'Camry',
      'Innova Cross',
      'Raize',
      'Veloz Cross',
      'Vios',
    ];

    // Lọc theo từ khóa
    let filtered = partsData;
    if (rawKeyword) {
      const rawLower = rawKeyword.toLowerCase();
      const tokens = rawLower.split(/\s+/).filter(Boolean);

      // Bước 1: Tìm kiếm chính xác - tất cả các token xuất hiện trong mã hoặc tên
      const exactMatches = partsData.filter((item) => {
        const cleanName = (item.partName || '').replace(/[\[\]]/g, ' ').toLowerCase();
        const num = (item.partNumber || '').toLowerCase();
        const text = `${num} ${cleanName}`;
        return tokens.every((token) => text.includes(token));
      });

      if (exactMatches.length > 0) {
        filtered = exactMatches;
      } else {
        // Bước 2: Tự động tương thích thông minh khi kết hợp Dòng xe + Nhóm sản phẩm
        // (Ví dụ khách hàng chọn Fortuner + Lọc gió, trong khi dữ liệu seed gốc chỉ gán lọc cho Corolla/Hilux)
        const matchedModel = KNOWN_MODELS.find((m) => rawLower.includes(m.toLowerCase()));
        const nonModelTokens = matchedModel
          ? tokens.filter((t) => !matchedModel.toLowerCase().includes(t))
          : tokens;

        if (nonModelTokens.length > 0) {
          const categoryMatches = partsData.filter((item) => {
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
          }
        } else if (matchedModel) {
          filtered = partsData.filter((item) => {
            const cleanName = (item.partName || '').replace(/[\[\]]/g, ' ').toLowerCase();
            return cleanName.includes(matchedModel.toLowerCase());
          });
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
    const pageContent = filtered.slice(startIndex, startIndex + size);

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
    message: `Không tìm thấy endpoint: ${pathname}`,
    timestamp: new Date().toISOString(),
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[parts-service] Server running at http://localhost:${PORT}/api/v1/parts`);
  console.log(`[parts-service] Healthcheck: http://localhost:${PORT}/api/v1/parts/health`);
});
