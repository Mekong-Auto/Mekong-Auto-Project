/**
 * Nhân sự xưởng dùng cho màn Tiếp nhận xe.
 *
 * BE chưa có API danh sách cố vấn/quản đốc (`GET /technicians` chỉ trả TECHNICIAN),
 * trong khi Job Card bắt buộc serviceAdvisorId + foremanId và BE kiểm foreman phải là
 * FOREMAN_QC. Hai UUID dưới đây là nhân sự seed của `workshop_personnel`; thay bằng
 * dữ liệu API ngay khi có endpoint (theo dõi BE-P3-12).
 */
export const RECEPTION_ADVISORS = [
  { id: '11111111-1111-4111-8111-111111111106', name: 'Cố vấn dịch vụ demo' },
];

export const RECEPTION_FOREMEN = [
  { id: '11111111-1111-4111-8111-111111111107', name: 'Quản đốc xưởng demo' },
];
