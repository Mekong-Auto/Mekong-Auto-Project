import {
  Award,
  BriefcaseBusiness,
  CheckCircle2,
  ChevronRight,
  Edit3,
  Mail,
  MapPin,
  Phone,
  Star,
  Target,
  UserRound,
} from 'lucide-react';
import './sales-profile.css';

export function SalesProfilePage() {
  return (
    <main className="sales-profile-page">
      <header className="sales-profile-page__heading">
        <div>
          <p className="sales-profile-page__eyebrow">SALES STAFF / ACCOUNT</p>
          <h1>Thông tin cá nhân</h1>
          <p>Quản lý hồ sơ, hiệu suất và thông tin tài khoản của bạn.</p>
        </div>
        <button className="sales-profile-page__edit" type="button"><Edit3 size={15} /> Chỉnh sửa hồ sơ</button>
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
            <header><div><span className="sales-profile-card__icon sales-profile-card__icon--blue"><UserRound size={17} /></span><div><h2>Thông tin liên hệ</h2><p>Thông tin hiển thị trong hệ thống nội bộ</p></div></div><button type="button" aria-label="Chỉnh sửa thông tin liên hệ"><Edit3 size={15} /></button></header>
            <dl className="sales-profile-contact-grid">
              <div><dt><Mail size={15} /> Email công việc</dt><dd>nguyen.van.minh@mekongauto.vn</dd></div>
              <div><dt><Phone size={15} /> Số điện thoại</dt><dd>0908 123 456</dd></div>
              <div><dt><BriefcaseBusiness size={15} /> Chức danh</dt><dd>Sales Executive</dd></div>
              <div><dt><MapPin size={15} /> Showroom</dt><dd>Mekong Auto 3S — Cần Thơ</dd></div>
            </dl>
          </section>

          <section className="sales-profile-card sales-profile-performance">
            <header><div><span className="sales-profile-card__icon sales-profile-card__icon--purple"><Target size={17} /></span><div><h2>Hiệu suất tháng 11</h2><p>Kết quả kinh doanh cá nhân</p></div></div><button className="sales-profile-link" type="button">Xem báo cáo <ChevronRight size={14} /></button></header>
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
    </main>
  );
}
