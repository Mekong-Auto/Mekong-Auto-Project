import { useCallback, useEffect, useState } from 'react';
import { apiEndpoints } from '@mekong/api-client';
import { getRoleLabel, useAuth } from '@mekong/auth';
import { AlertTriangle, BadgeCheck, BarChart3, ShieldCheck, Wrench } from 'lucide-react';

export function AdminOverviewPage({ section }: { section: 'system' | 'executive' | 'sales-manager' }) {
  const { user } = useAuth();
  const titles = {
    system: {
      eyebrow: 'SYSTEM_ADMIN',
      title: 'Quản trị Hệ thống & Phân quyền',
      desc: 'Quản lý tài khoản, RBAC 12 vai trò, danh mục kỹ thuật xưởng và cấu hình bảo hành/triệu hồi.',
    },
    executive: {
      eyebrow: 'GENERAL_MANAGER',
      title: 'Bảng điều hành Giám đốc Đại lý',
      desc: 'Tổng quan doanh thu 3S, tồn kho xe/phụ tùng, hiệu suất xưởng và báo cáo điều hành.',
    },
    'sales-manager': {
      eyebrow: 'SALES_MANAGER',
      title: 'Quản lý Kinh doanh & Phê duyệt',
      desc: 'Giám sát Lead, phê duyệt chiết khấu vượt hạn mức và quản lý giữ VIN.',
    },
  }[section];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-line bg-white p-6">
        <p className="text-[11px] font-bold tracking-[0.16em] text-brand-600 uppercase">{titles.eyebrow}</p>
        <h1 className="mt-1 text-2xl font-extrabold text-ink">{titles.title}</h1>
        <p className="mt-2 text-sm text-muted">{titles.desc}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-line bg-white p-5">
          <ShieldCheck size={20} className="text-ink" />
          <p className="mt-3 text-sm font-bold text-ink">Phiên đăng nhập Quản trị</p>
          <p className="mt-1 text-xs text-muted">
            Tài khoản: <span className="font-mono text-ink">{user?.username}</span> ({getRoleLabel(user?.roles ?? [])})
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5">
          <BarChart3 size={20} className="text-ink" />
          <p className="mt-3 text-sm font-bold text-ink">Cổng quản trị tách biệt</p>
          <p className="mt-1 text-xs text-muted">
            Hoạt động độc lập với Staff Portal và Customer Portal qua API Gateway tập trung.
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5">
          <BadgeCheck size={20} className="text-ink" />
          <p className="mt-3 text-sm font-bold text-ink">Quyền hạn kích hoạt</p>
          <p className="mt-1 font-mono text-[11px] text-muted">{(user?.roles ?? []).join(', ')}</p>
        </div>
      </div>
    </div>
  );
}

export function AdminDirectorSectionPage({
  section,
}: {
  section: 'business' | 'service' | 'parts' | 'approvals' | 'reports';
}) {
  const sections = {
    business: {
      title: 'Quản lý kinh doanh',
      description: 'Theo dõi tổng quan kinh doanh, hợp đồng và tình trạng kho xe.',
      items: ['Tổng quan kinh doanh', 'Hợp đồng', 'Kho xe'],
    },
    service: {
      title: 'Quản lý dịch vụ',
      description: 'Giám sát hoạt động xưởng, lệnh sửa chữa, bảo hành và triệu hồi.',
      items: ['Tổng quan xưởng', 'Lệnh sửa chữa', 'Bảo hành và triệu hồi'],
    },
    parts: {
      title: 'Quản lý phụ tùng',
      description: 'Theo dõi tồn kho, nhập xuất và tình trạng đặt hàng phụ tùng.',
      items: ['Tổng quan kho', 'Nhập xuất', 'Đặt hàng'],
    },
    approvals: {
      title: 'Phê duyệt',
      description: 'Xử lý các yêu cầu đang chờ giám đốc đại lý phê duyệt.',
      items: ['Chờ phê duyệt', 'Đã xử lý', 'Chi tiết yêu cầu'],
    },
    reports: {
      title: 'Báo cáo',
      description: 'Xem và tổng hợp báo cáo kinh doanh, dịch vụ, phụ tùng và toàn đại lý.',
      items: ['Báo cáo kinh doanh', 'Báo cáo dịch vụ', 'Báo cáo phụ tùng', 'Báo cáo tổng hợp'],
    },
  }[section];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-line bg-white p-6">
        <p className="text-[11px] font-bold tracking-[0.16em] text-brand-600 uppercase">GENERAL_MANAGER</p>
        <h1 className="mt-1 text-2xl font-extrabold text-ink">{sections.title}</h1>
        <p className="mt-2 text-sm text-muted">{sections.description}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sections.items.map((item) => (
          <div key={item} className="rounded-2xl border border-line bg-white p-5">
            <p className="text-sm font-bold text-ink">{item}</p>
            <p className="mt-1 text-xs text-muted">Chức năng dành cho Giám đốc Đại lý</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminWarrantyPage() {
  const { session } = useAuth();
  const [campaigns, setCampaigns] = useState<Array<{ id: string; title?: string; campaignCode?: string; status?: string }>>([]);
  const [claims, setClaims] = useState<Array<{ id: number | string; vin?: string; status?: string }>>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const headers = {
        Accept: 'application/json',
        ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
      };
      const [cRes, wRes] = await Promise.all([
        fetch(`${apiEndpoints.workshop}/api/v1/services/recalls/campaigns`, { headers }),
        fetch(`${apiEndpoints.workshop}/api/v1/services/warranty-claims`, { headers }),
      ]);
      const errs: string[] = [];
      if (cRes.ok) {
        const d = await cRes.json();
        setCampaigns(Array.isArray(d) ? d : (d.data ?? []));
      } else {
        errs.push(`Recall Campaigns (HTTP ${cRes.status})`);
      }
      if (wRes.ok) {
        const w = await wRes.json();
        setClaims(Array.isArray(w) ? w : (w.data ?? []));
      } else {
        errs.push(`Warranty Claims (HTTP ${wRes.status})`);
      }
      if (errs.length > 0) {
        setError(`Không thể tải đầy đủ dữ liệu: ${errs.join(', ')}.`);
      }
    } catch {
      setError('Không thể tải dữ liệu bảo hành và chiến dịch triệu hồi.');
    }
  }, [session?.accessToken]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between rounded-2xl border border-line bg-white p-6">
        <div>
          <p className="text-[11px] font-bold tracking-[0.16em] text-brand-600 uppercase">Dùng chung Admin & Warranty Specialist</p>
          <h1 className="mt-1 text-2xl font-extrabold text-ink">Chính sách Bảo hành & Chiến dịch Triệu hồi</h1>
          <p className="mt-1 text-sm text-muted">
            Quản lý tập trung chiến dịch triệu hồi và các yêu cầu bảo hành theo phân quyền hệ thống.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-xl border border-line px-4 py-2 text-xs font-bold text-ink hover:bg-mist"
        >
          Làm mới
        </button>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}

      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-line bg-white p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
            <AlertTriangle size={16} /> Chiến dịch Triệu hồi ({campaigns.length})
          </h2>
          <div className="mt-3 space-y-2 text-xs">
            {campaigns.length === 0 ? (
              <p className="text-muted">Chưa có chiến dịch triệu hồi.</p>
            ) : (
              campaigns.map((c) => (
                <div key={c.id} className="rounded-xl border border-line p-3">
                  <p className="font-bold text-ink">{c.title ?? c.campaignCode ?? c.id}</p>
                  <p className="text-muted">Trạng thái: {c.status ?? 'ACTIVE'}</p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-white p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
            <BadgeCheck size={16} /> Warranty Claims ({claims.length})
          </h2>
          <div className="mt-3 space-y-2 text-xs">
            {claims.length === 0 ? (
              <p className="text-muted">Chưa có warranty claim.</p>
            ) : (
              claims.map((cl) => (
                <div key={String(cl.id)} className="rounded-xl border border-line p-3">
                  <p className="font-mono font-bold text-ink">{cl.vin ?? `#${String(cl.id)}`}</p>
                  <p className="text-muted">Trạng thái: {cl.status ?? 'PENDING'}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminWorkshopCatalogPage() {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-line bg-white p-6">
        <p className="text-[11px] font-bold tracking-[0.16em] text-red-600 uppercase">Chỉ dành riêng SYSTEM_ADMIN</p>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-extrabold text-ink">
          <Wrench size={22} /> Quản trị Danh mục Xưởng
        </h1>
        <p className="mt-2 text-sm text-muted">
          Quản trị khoang sửa chữa (`service-bays`), kỹ thuật viên (`technicians`), gói bảo dưỡng (`maintenance-packages`) và gói/nhóm kiểm tra (`inspection-packages`). Các endpoint `/api/v1/services/admin/**` này được khóa riêng cho `ADMIN` / `SYSTEM_ADMIN`.
        </p>
      </div>
    </div>
  );
}
