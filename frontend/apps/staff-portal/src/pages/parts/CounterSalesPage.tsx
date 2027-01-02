import { PageHeader } from '@mekong/ui';
import { CounterSalesTab } from '../../features/parts';

export function CounterSalesPage() {
  return (
    <div className="staff-parts flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Bán phụ tùng tại quầy"
        sub="Lập phiếu bán tại quầy, kiểm tra giá và tồn kho, tra cứu lịch sử bán hàng."
      />
      <CounterSalesTab />
    </div>
  );
}
