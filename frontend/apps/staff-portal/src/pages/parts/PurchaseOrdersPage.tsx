import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { PageHeader } from '@mekong/ui';
import { PurchaseOrdersTab } from '../../features/parts';

interface PreFillState {
  preFillPO?: { partNumber: string; quantity: number } | null;
}

export function PurchaseOrdersPage() {
  const location = useLocation();
  const state = location.state as PreFillState | null;
  const [preFill, setPreFill] = useState<{ partNumber: string; quantity: number } | null>(
    state?.preFillPO ?? null,
  );

  useEffect(() => {
    if (state?.preFillPO) {
      setPreFill(state.preFillPO);
    }
  }, [state]);

  return (
    <div className="staff-parts flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Đặt hàng hãng OEM"
        sub="Theo dõi đơn đặt hãng, lịch giao hàng và số lượng đã nhận từng đợt."
      />
      <PurchaseOrdersTab initialPreFill={preFill} onClearPreFill={() => setPreFill(null)} />
    </div>
  );
}
