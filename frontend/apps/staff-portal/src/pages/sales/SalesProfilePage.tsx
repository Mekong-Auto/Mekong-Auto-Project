import { useState } from 'react';
import {
  Award,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Download,
  Edit3,
  Mail,
  MapPin,
  Phone,
  Save,
  Star,
  Target,
  UserRound,
  X,
} from 'lucide-react';
import './sales-profile.css';

export function SalesProfilePage() {
  const [modal, setModal] = useState<'edit' | 'report' | null>(null);
  return (
    <main className="sales-profile-page">
      <header className="sales-profile-page__heading">
        <div>
          <p className="sales-profile-page__eyebrow">SALES STAFF / ACCOUNT</p>
          <h1>Thông tin cá nhân</h1>
          <small className="sales-data-source">Dữ liệu mẫu</small>
          <p>Quản lý hồ sơ, hiệu suất và thông tin tài khoản của bạn.</p>
        </div>
        <button className="sales-profile-page__edit" onClick={() => setModal('edit')} type="button"><Edit3 size={15} /> Chỉnh sửa hồ sơ</button>
      </header>

      <section className="sales-profile-hero">
        <div className="sales-profile-hero__glow" />
        <div className="sales-profile-hero__identity">
          <div className="sales-profile-avatar">NM<span>●</span></div>
          <div>
            <div className="sales-profile-name-row"><h2>Nguyễn Văn Minh</h2><span><CheckCircle2 size={13} /> Đã xác thực</span></div>
            <p className="sales-profile-role">Sales Executive <i /> Mekong Auto 3S</p>
            <p className="sales-profile-location"><MapPin size={14} /> Cần Thơ, Việt Nam</p>
          </div>
        </div>
        <div className="sales-profile-hero__stats">
          <div><strong>4.8</strong><span><Star size={12} fill="currentColor" /> Đánh giá</span></div>
          <div><strong>86%</strong><span>Tỷ lệ chốt</span></div>
          <div><strong>03</strong><span>Năm kinh nghiệm</span></div>
        </div>
      </section>

      <div className="sales-profile-grid">
        <div className="sales-profile-main">
          <section className="sales-profile-card">
            <header><div><span className="sales-profile-card__icon sales-profile-card__icon--blue"><UserRound size={17} /></span><div><h2>Thông tin liên hệ</h2><p>Thông tin hiển thị trong hệ thống nội bộ</p></div></div><button onClick={() => setModal('edit')} type="button" aria-label="Chỉnh sửa thông tin liên hệ"><Edit3 size={15} /></button></header>
            <dl className="sales-profile-contact-grid">
              <div><dt><Mail size={15} /> Email công việc</dt><dd>nguyen.van.minh@mekongauto.vn</dd></div>
              <div><dt><Phone size={15} /> Số điện thoại</dt><dd>0908 123 456</dd></div>
              <div><dt><BriefcaseBusiness size={15} /> Chức danh</dt><dd>Sales Executive</dd></div>
              <div><dt><MapPin size={15} /> Showroom</dt><dd>Mekong Auto 3S — Cần Thơ</dd></div>
            </dl>
          </section>

          <section className="sales-profile-card sales-profile-performance">
            <header><div><span className="sales-profile-card__icon sales-profile-card__icon--purple"><Target size={17} /></span><div><h2>Hiệu suất tháng 11</h2><p>Kết quả kinh doanh cá nhân</p></div></div><button className="sales-profile-link" onClick={() => setModal('report')} type="button">Xem báo cáo <ChevronRight size={14} /></button></header>
            <div className="sales-profile-metrics">
              <div><span>Doanh số</span><strong>6,8 tỷ</strong><small className="is-up">+12,4%</small></div>
              <div><span>Báo giá</span><strong>25</strong><small className="is-up">+8,5%</small></div>
              <div><span>Lái thử</span><strong>18</strong><small className="is-up">+6,2%</small></div>
            </div>
            <div className="sales-profile-progress"><div><span>Tiến độ mục tiêu</span><strong>78%</strong></div><div className="sales-profile-progress__track"><span /></div><small>Còn 1,9 tỷ để đạt mục tiêu tháng</small></div>
          </section>

          <section className="sales-profile-card">
            <header><div><span className="sales-profile-card__icon sales-profile-card__icon--orange"><Award size={17} /></span><div><h2>Thành tích & chứng nhận</h2><p>Những cột mốc nổi bật của bạn</p></div></div></header>
            <div className="sales-profile-awards"><div><span>🏆</span><div><strong>Top Sales tháng 10</strong><small>Đạt doanh số cao nhất showroom</small></div></div><div><span>✦</span><div><strong>Product Specialist</strong><small>Chứng nhận chuyên gia sản phẩm</small></div></div></div>
          </section>
        </div>

      </div>
      {modal === 'edit' && <EditProfileModal onClose={() => setModal(null)} />}
      {modal === 'report' && <SalesReportModal onClose={() => setModal(null)} />}
    </main>
  );
}

function EditProfileModal({ onClose }: { onClose: () => void }) {
  return <div className="sales-profile-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><form className="sales-profile-modal" onSubmit={(event) => { event.preventDefault(); onClose(); }}><header><div><p>SALES STAFF / ACCOUNT</p><h2>Chỉnh sửa hồ sơ</h2><span>Cập nhật thông tin hiển thị trong hệ thống nội bộ.</span></div><button aria-label="Đóng" onClick={onClose} type="button"><X size={18} /></button></header><div className="sales-profile-form"><div className="sales-profile-form__avatar">NM</div><div className="sales-profile-form__fields"><label>Họ và tên<input defaultValue="Nguyễn Văn Minh" required /></label><label>Chức danh<input defaultValue="Sales Executive" /></label><label>Email công việc<input defaultValue="nguyen.van.minh@mekongauto.vn" type="email" required /></label><label>Số điện thoại<input defaultValue="0908 123 456" required /></label><label>Showroom<select defaultValue="Mekong Auto 3S — Cần Thơ"><option>Mekong Auto 3S — Cần Thơ</option><option>Mekong Auto 3S — TP. Hồ Chí Minh</option></select></label><label>Địa điểm làm việc<input defaultValue="Cần Thơ, Việt Nam" /></label><label className="sales-profile-form__wide">Giới thiệu<textarea defaultValue="Tư vấn sản phẩm và đồng hành cùng khách hàng trong suốt hành trình mua xe." /></label></div></div><footer><button onClick={onClose} type="button">Hủy</button><button className="sales-profile-modal__primary" type="submit"><Save size={14} />Lưu thay đổi</button></footer></form></div>;
}

function SalesReportModal({ onClose }: { onClose: () => void }) {
  return <div className="sales-profile-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="sales-profile-modal sales-profile-report-modal"><header><div><p>SALES STAFF / REPORT</p><h2>Báo cáo hiệu suất cá nhân</h2><span>Tổng hợp kết quả kinh doanh tháng 11/2026.</span></div><div className="sales-profile-report-actions"><button type="button"><CalendarDays size={14} />Tháng 11/2026</button><button aria-label="Đóng" onClick={onClose} type="button"><X size={18} /></button></div></header><div className="sales-profile-report-body"><div className="sales-profile-report-kpis"><article><small>Doanh số</small><strong>6,8 tỷ</strong><span>+12,4% so với tháng trước</span></article><article><small>Tỷ lệ chốt</small><strong>86%</strong><span>+5,2% so với tháng trước</span></article><article><small>Báo giá đã gửi</small><strong>25</strong><span>18 báo giá đang xử lý</span></article><article><small>Khách hàng mới</small><strong>32</strong><span>+8 khách trong tháng</span></article></div><div className="sales-profile-report-chart"><div className="sales-profile-report-section-title"><div><h3>Tiến độ doanh số</h3><span>Mục tiêu tháng: 8,7 tỷ</span></div><strong>78%</strong></div><div className="sales-profile-report-track"><span /></div><div className="sales-profile-report-legend"><span>Đã đạt <b>6,8 tỷ</b></span><span>Còn lại <b>1,9 tỷ</b></span></div></div><div className="sales-profile-report-table"><h3>Hoạt động trong tháng</h3><div><span>Loại hoạt động</span><span>Số lượng</span><span>Tỷ lệ hoàn thành</span></div><div><b>Báo giá</b><span>25</span><strong>83%</strong></div><div><b>Lái thử</b><span>18</span><strong>90%</strong></div><div><b>Hợp đồng</b><span>7</span><strong>78%</strong></div><div><b>Giao xe</b><span>4</span><strong>100%</strong></div></div></div><footer><button onClick={onClose} type="button">Đóng</button><button className="sales-profile-modal__primary" type="button"><Download size={14} />Xuất báo cáo</button></footer></section></div>;
}
