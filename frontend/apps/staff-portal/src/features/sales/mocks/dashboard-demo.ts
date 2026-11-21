export interface SalesDashboardDemo {
  metrics: {
    leads: number;
    newCustomers: number;
    vehiclesSold: number;
    revenueMillions: number;
  };
  monthlySales: Array<{
    label: string;
    revenueMillions: number;
    vehiclesSold: number;
  }>;
  productMix: Array<{
    name: string;
    share: number;
    color: string;
  }>;
  topSalespeople: Array<{
    name: string;
    vehiclesSold: number;
    revenueMillions: number;
    initials: string;
    color: string;
  }>;
  appointments: Array<{
    time: string;
    title: string;
    customer: string;
    kind: 'drive' | 'quote' | 'contract' | 'follow-up';
  }>;
  notifications: Array<{
    title: string;
    time: string;
    kind: 'urgent' | 'info';
  }>;
}

export const salesDashboardDemo: SalesDashboardDemo = {
  metrics: {
    leads: 248,
    newCustomers: 112,
    vehiclesSold: 87,
    revenueMillions: 68.5,
  },
  monthlySales: [
    { label: 'T1/2025', revenueMillions: 42.3, vehiclesSold: 18 },
    { label: 'T2/2025', revenueMillions: 48.7, vehiclesSold: 22 },
    { label: 'T3/2025', revenueMillions: 55.1, vehiclesSold: 25 },
    { label: 'T4/2025', revenueMillions: 60.2, vehiclesSold: 28 },
    { label: 'T5/2025', revenueMillions: 68.5, vehiclesSold: 31 },
    { label: 'T6/2025', revenueMillions: 71, vehiclesSold: 34 },
  ],
  productMix: [
    { name: 'Camry', share: 28.7, color: '#3185f5' },
    { name: 'Corolla Cross', share: 32.2, color: '#37bd91' },
    { name: 'Hilux', share: 24.1, color: '#ffc83d' },
    { name: 'Innova', share: 9.2, color: '#b66de5' },
    { name: 'Khác', share: 5.8, color: '#9581f2' },
  ],
  topSalespeople: [
    { name: 'Trần Thị Mai Anh', vehiclesSold: 18, revenueMillions: 274.5, initials: 'MA', color: '#e8b99a' },
    { name: 'Nguyễn Văn Minh', vehiclesSold: 15, revenueMillions: 228.7, initials: 'VM', color: '#9ab9d4' },
    { name: 'Lê Hoàng Nam', vehiclesSold: 14, revenueMillions: 212.3, initials: 'HN', color: '#dfaa94' },
    { name: 'Phạm Thị Hồng', vehiclesSold: 12, revenueMillions: 185.6, initials: 'TH', color: '#d8b0c1' },
    { name: 'Đỗ Minh Tuấn', vehiclesSold: 11, revenueMillions: 168.9, initials: 'MT', color: '#a8bd9b' },
  ],
  appointments: [
    { time: '09:00', title: 'Lái thử Toyota Corolla Cross', customer: 'Nguyễn Thị Bích Ngọc', kind: 'drive' },
    { time: '10:30', title: 'Tư vấn báo giá Camry', customer: 'Lê Văn Dũng', kind: 'quote' },
    { time: '14:00', title: 'Ký hợp đồng', customer: 'Trần Minh Tuấn', kind: 'contract' },
    { time: '15:30', title: 'Chăm sóc khách hàng', customer: 'Phạm Thị Hằng', kind: 'follow-up' },
  ],
  notifications: [
    { title: 'Khách hàng Nguyễn Văn A đã đặt lịch lái thử', time: '5 phút trước', kind: 'urgent' },
    { title: 'Hợp đồng #HD001245 đã được ký', time: '15 phút trước', kind: 'info' },
    { title: 'Báo giá #BG001235 đã được duyệt', time: '1 giờ trước', kind: 'info' },
    { title: 'Có 3 khách hàng quan tâm Toyota Hilux', time: '1 giờ trước', kind: 'info' },
  ],
};
