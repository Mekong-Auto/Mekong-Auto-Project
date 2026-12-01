import { AlertCircle, ArrowLeft, Database, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, CardHead, PageHeader } from '@mekong/ui';
import { demoCustomers } from '../../../features/sales/data/demo-customers';
import { useCustomer } from '../../../features/sales/hooks/use-customers';
import { SalesApiError } from '../../../features/sales/services/sales-api';
import type { PreferredContactMethod } from '../../../features/sales/types';

const CONTACT_METHOD_LABELS: Record<PreferredContactMethod, string> = {
  PHONE: 'Điện thoại',
  EMAIL: 'Email',
  SMS: 'SMS',
  OTHER: 'Khác',
};

function formatDate(value: string | null): string {
  if (!value) return 'Chưa cập nhật';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Ngày không hợp lệ';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function maskIdentityNumber(value: string | null): string {
  if (!value) return 'Chưa cập nhật';
  return `${'•'.repeat(Math.max(value.length - 4, 0))}${value.slice(-4)}`;
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-white px-3.5 py-3">
      <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 break-words text-[13px] font-semibold text-ink">{value}</p>
    </div>
  );
}

export function CustomerProfilePage({
  customerId,
  demoOnly = false,
}: {
  customerId: string;
  demoOnly?: boolean;
}) {
  const customerQuery = useCustomer(customerId, !demoOnly);
  const customer = demoOnly ? demoCustomers.find((item) => item.id === customerId) : customerQuery.data;
  const errorMessage =
    customerQuery.error instanceof SalesApiError
      ? customerQuery.error.message
      : customerQuery.error instanceof Error
        ? customerQuery.error.message
        : 'Không thể tải hồ sơ khách hàng.';

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · CRM"
        title={customer?.fullName ?? 'Hồ sơ khách hàng'}
        sub={customer ? `Mã hồ sơ ${customer.id}` : 'Thông tin chi tiết khách hàng.'}
        actions={
          <Link
            to="/staff/sales/customers"
            className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-white px-3 text-[11.5px] font-bold text-ink hover:bg-mist-1"
          >
            <ArrowLeft size={14} /> Danh sách khách hàng
          </Link>
        }
      />

      {demoOnly ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
          <Database size={15} className="mt-0.5 shrink-0" />
          <p>Đang xem hồ sơ minh họa; dữ liệu không đến từ Backend.</p>
        </div>
      ) : null}

      {!demoOnly && customerQuery.isPending ? (
        <Card>
          <div className="flex items-center gap-2 p-6 text-[12px] text-muted" role="status">
            <RefreshCw size={15} className="animate-spin" /> Đang tải hồ sơ khách hàng…
          </div>
        </Card>
      ) : null}

      {!demoOnly && customerQuery.isError ? (
        <Card>
          <div className="flex items-start gap-2 p-5 text-[12px] text-red-700" role="alert">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-bold">Không thể tải hồ sơ khách hàng</p>
              <p className="mt-1">{errorMessage}</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => void customerQuery.refetch()}
                disabled={customerQuery.isFetching}
              >
                Thử lại
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {customer ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHead title="Thông tin cá nhân" sub="Thông tin nhận diện trong hồ sơ khách hàng." />
            <div className="grid gap-3 p-4 sm:grid-cols-2">
              <ProfileField label="Họ và tên" value={customer.fullName} />
              <ProfileField label="Số điện thoại" value={customer.phone} />
              <ProfileField label="Email" value={customer.email ?? 'Chưa cập nhật'} />
              <ProfileField label="Số giấy tờ" value={maskIdentityNumber(customer.identityNumber)} />
              <div className="sm:col-span-2">
                <ProfileField label="Địa chỉ" value={customer.address ?? 'Chưa cập nhật'} />
              </div>
            </div>
          </Card>

          <Card>
            <CardHead title="Liên hệ và chăm sóc" sub="Tùy chọn liên hệ và lịch sử cập nhật hồ sơ." />
            <div className="grid gap-3 p-4">
              <ProfileField
                label="Kênh liên hệ ưu tiên"
                value={
                  customer.preferredContactMethod
                    ? CONTACT_METHOD_LABELS[customer.preferredContactMethod]
                    : 'Chưa thiết lập'
                }
              />
              <div className="rounded-xl border border-line bg-white px-3.5 py-3">
                <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">Thông tin marketing</p>
                <div className="mt-1.5">
                  <Badge tone={customer.consentMarketing ? 'success' : 'neutral'}>
                    {customer.consentMarketing ? 'Đã đồng ý nhận thông tin' : 'Chưa đồng ý nhận thông tin'}
                  </Badge>
                </div>
              </div>
              <ProfileField label="Ngày tạo hồ sơ" value={formatDate(customer.createdAt)} />
              <ProfileField label="Cập nhật lần cuối" value={formatDate(customer.updatedAt)} />
            </div>
          </Card>
        </div>
      ) : null}

      {demoOnly && !customer ? (
        <Card>
          <div className="p-8 text-center">
            <p className="text-[13px] font-bold text-ink">Không tìm thấy hồ sơ minh họa</p>
            <Link to="/staff/sales/customers" className="mt-2 inline-block text-[12px] font-bold text-brand-700">
              Quay lại danh sách khách hàng
            </Link>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
