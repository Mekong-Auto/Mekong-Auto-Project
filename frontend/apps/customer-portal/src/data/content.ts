/** Nội dung tĩnh dùng cho trang chủ và các trang dịch vụ. */

export const dealer = {
  name: 'Mekong Auto',
  legalName: 'Công ty TNHH Mekong Auto',
  address: '123 Quốc lộ 1A, Phường Tân Hiệp, TP. Biên Hòa, Đồng Nai',
  hotline: '1900 6868',
  hotlineHref: 'tel:19006868',
  email: 'hello@mekongauto.vn',
  hours: 'Thứ 2 – Thứ 7: 08:00 – 18:00 · Chủ nhật: 08:00 – 17:00',
  mapUrl: 'https://maps.google.com/?q=Bien+Hoa+Dong+Nai',
} as const;

export const brandStats = [
  { value: '25', label: 'khoang dịch vụ chuẩn 3S' },
  { value: '1.200+', label: 'lượt xe phục vụ mỗi tháng' },
  { value: '4,9/5', label: 'điểm hài lòng của khách hàng' },
  { value: '12', label: 'năm đồng hành cùng khách hàng' },
];

export const pillars = [
  {
    no: '01',
    key: 'Sales',
    title: 'Kinh doanh xe',
    description:
      'Tư vấn theo nhu cầu thật, báo giá minh bạch tới từng khoản phí lăn bánh và giữ đúng chiếc xe bạn chọn.',
    points: ['Báo giá lăn bánh minh bạch', 'Giữ VIN độc quyền', 'Hỗ trợ trả góp 85%'],
  },
  {
    no: '02',
    key: 'Service',
    title: 'Dịch vụ xưởng',
    description:
      '25 khoang dịch vụ, quy trình tiếp nhận – sửa chữa – QC hai lớp, cập nhật tiến độ theo thời gian thực.',
    points: ['Đặt hẹn trực tuyến', 'Theo dõi tiến độ realtime', 'QC trước khi bàn giao'],
  },
  {
    no: '03',
    key: 'Parts',
    title: 'Phụ tùng chính hãng',
    description:
      'Hơn 6.000 mã phụ tùng sẵn kho, đặt hàng bổ sung từ hãng khi cần và giữ chỗ cho đúng lệnh sửa chữa.',
    points: ['6.000+ mã phụ tùng', 'Tra cứu theo VIN', 'Đặt hàng bổ sung nhanh'],
  },
];

export const buyingJourney = [
  {
    step: '01',
    title: 'Chọn xe và lái thử',
    description: 'Đặt lịch lái thử trực tuyến, đội ngũ tư vấn chuẩn bị sẵn xe và lộ trình phù hợp.',
  },
  {
    step: '02',
    title: 'Báo giá và giữ VIN',
    description:
      'Báo giá chi tiết đến từng khoản phí. Chiếc xe bạn chọn được khóa giữ riêng, không bán trùng.',
  },
  {
    step: '03',
    title: 'Hợp đồng và thanh toán',
    description:
      'Ký hợp đồng, đặt cọc và hoàn tất thanh toán. Hỗ trợ hồ sơ vay ngân hàng và thu chi hộ đăng ký xe.',
  },
  {
    step: '04',
    title: 'PDI và bàn giao',
    description:
      'Xe được kiểm tra PDI trước bàn giao, kèm biên bản và hồ sơ bảo hành điện tử theo số VIN.',
  },
];

export interface MaintenancePackage {
  id: string;
  km: number;
  label: string;
  duration: string;
  price: number;
  items: string[];
}

export const maintenancePackages: MaintenancePackage[] = [
  {
    id: 'pkg-5000',
    km: 5_000,
    label: '5.000 km',
    duration: 'Khoảng 60 phút',
    price: 890_000,
    items: ['Thay dầu động cơ', 'Kiểm tra 20 hạng mục', 'Rửa xe miễn phí'],
  },
  {
    id: 'pkg-10000',
    km: 10_000,
    label: '10.000 km',
    duration: 'Khoảng 90 phút',
    price: 1_390_000,
    items: ['Thay dầu & lọc dầu', 'Đảo lốp', 'Kiểm tra phanh, gầm'],
  },
  {
    id: 'pkg-20000',
    km: 20_000,
    label: '20.000 km',
    duration: 'Khoảng 2 giờ',
    price: 2_190_000,
    items: ['Thay lọc gió động cơ', 'Thay lọc gió điều hòa', 'Kiểm tra hệ thống treo'],
  },
  {
    id: 'pkg-40000',
    km: 40_000,
    label: '40.000 km',
    duration: 'Khoảng 3 giờ',
    price: 3_490_000,
    items: ['Thay dầu hộp số', 'Vệ sinh kim phun', 'Kiểm tra toàn diện 40 hạng mục'],
  },
];

export const serviceBenefits = [
  {
    title: 'Đặt hẹn trong 60 giây',
    description: 'Chọn dịch vụ, khung giờ và xưởng mong muốn. Xác nhận qua điện thoại trong 15 phút.',
  },
  {
    title: 'Theo dõi tiến độ realtime',
    description: 'Mỗi hạng mục được cập nhật trạng thái theo từng khoang, bạn biết xe đang ở đâu.',
  },
  {
    title: 'Báo giá trước khi sửa',
    description: 'Không phát sinh ngoài báo giá đã duyệt. Bạn quyết định từng hạng mục thay thế.',
  },
  {
    title: 'Nhắc bảo dưỡng theo km',
    description: 'Hệ thống nhắc theo số km và thời gian thực tế của chính chiếc xe bạn sở hữu.',
  },
];

export const testimonials = [
  {
    name: 'Anh Trần Quốc Huy',
    vehicle: 'Camry 2.5HV · Biên Hòa',
    rating: 5,
    quote:
      'Lần đầu tiên tôi biết chính xác xe mình đang ở khoang nào, thợ làm đến đâu. Nhận xe đúng giờ như đã hẹn.',
  },
  {
    name: 'Chị Nguyễn Thu Hà',
    vehicle: 'Corolla Cross 1.8V · Long Thành',
    rating: 5,
    quote:
      'Báo giá rõ ràng, không phát sinh. Phần mềm còn nhắc tôi mốc bảo dưỡng tiếp theo nên không lo quên.',
  },
  {
    name: 'Anh Phạm Văn Dũng',
    vehicle: 'Hilux 4x4 Adventure · Nhơn Trạch',
    rating: 4,
    quote:
      'Xe tải chạy công trình nên hay hỏng vặt. Đặt lịch qua điện thoại trước đây mất cả buổi, giờ chỉ vài phút.',
  },
];

export const faqs = [
  {
    question: 'Đặt lịch lái thử có mất phí không?',
    answer:
      'Hoàn toàn miễn phí. Bạn chỉ cần mang theo giấy phép lái xe còn hiệu lực. Đại lý sẽ chuẩn bị xe và lộ trình lái thử phù hợp với dòng xe bạn chọn.',
  },
  {
    question: 'Tôi cần chuẩn bị gì khi đưa xe đi bảo dưỡng?',
    answer:
      'Chỉ cần số VIN hoặc biển số xe. Đại lý tra cứu lịch sử bảo dưỡng theo VIN, đề xuất mốc bảo dưỡng phù hợp và gửi báo giá để bạn duyệt trước khi thực hiện.',
  },
  {
    question: 'Làm sao biết xe của tôi có thuộc diện triệu hồi?',
    answer:
      'Tra cứu số VIN tại mục Tra cứu VIN. Hệ thống đối chiếu với danh sách chiến dịch triệu hồi của hãng và hiển thị cảnh báo ngay khi có kết quả.',
  },
  {
    question: 'Có thể theo dõi tiến độ sửa chữa từ xa không?',
    answer:
      'Có. Sau khi tiếp nhận, mỗi hạng mục công việc được cập nhật trạng thái theo thời gian thực. Bạn xem được khoang đang thực hiện, kỹ thuật viên phụ trách và thời gian dự kiến hoàn tất.',
  },
  {
    question: 'Giá trên website đã bao gồm phí lăn bánh chưa?',
    answer:
      'Giá hiển thị là giá niêm yết tham khảo, chưa gồm phí trước bạ, phí đăng ký và bảo hiểm. Đại lý sẽ gửi báo giá lăn bánh chi tiết theo tỉnh/thành nơi bạn đăng ký.',
  },
];

export const recallNotice = {
  campaignId: 'RC-2026-TAKATA-01',
  name: 'Thay thế cụm bơm khí túi khí phía người lái',
  affected: 50,
  sold: 37,
  action: 'Đặt lịch xử lý miễn phí',
};
