import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@mekong/ui';
import { ReorderSuggestionsTab } from '../../features/parts';

export function ReorderSuggestionsPage() {
  const navigate = useNavigate();

  return (
    <div className="staff-parts flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Đề xuất đặt hàng"
        sub="Đối chiếu tồn khả dụng, định mức an toàn và hàng đang vận chuyển."
      />
      <ReorderSuggestionsTab
        onNavigateToCreatePO={(item) => {
          navigate('/staff/parts/purchase-orders', {
            state: { preFillPO: item },
          });
        }}
      />
    </div>
  );
}
