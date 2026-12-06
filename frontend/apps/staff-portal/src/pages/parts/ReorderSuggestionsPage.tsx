import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@mekong/ui';
import { ReorderSuggestionsTab } from '../../features/parts';

export function ReorderSuggestionsPage() {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Đề xuất đặt hàng"
        sub="Phân tích tự động dựa trên tồn khả dụng, định mức an toàn và số lượng OEM đang vận chuyển từ Backend."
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
