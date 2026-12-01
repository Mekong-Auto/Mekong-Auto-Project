import { PageHeader } from '@mekong/ui';
import { CounterSalesTab } from '../../features/parts';

export function CounterSalesPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Bán phụ tùng tại quầy"
        sub="Lập phiếu bán lẻ POS, xác thực giá niêm yết & tồn kho, kiểm soát Idempotency chống trừ kho 2 lần và tra cứu lịch sử."
      />
      <CounterSalesTab />
    </div>
  );
}
