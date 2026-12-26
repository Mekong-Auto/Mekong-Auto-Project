import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiRequestError } from '../services/axiosClient';
import { salesService, type SalesPromotion, type SalesQuotationRecord } from '../services/salesService';
import { COLORS, FONTS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { PaginationBar } from './PaginationBar';
import { useRoleTheme } from '../theme/RoleThemeContext';

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const decimal = new Intl.NumberFormat('vi-VN');

type Props = {
  quote: SalesQuotationRecord;
  disabled: boolean;
  onChange: (id: string | null) => Promise<void>;
};

export function SalesQuotationPromotions({ quote, disabled, onChange }: Props) {
  const theme = useRoleTheme();
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof salesService.getActivePromotions>>>();
  const [listError, setListError] = useState('');
  const [writeError, setWriteError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (page === 0) return;
    const controller = new AbortController();
    void salesService.getActivePromotions(page, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult(data);
    }).catch((error) => {
      if (!controller.signal.aborted) setListError(error instanceof Error ? error.message : 'Chưa tải được khuyến mãi.');
    });
    return () => controller.abort();
  }, [page, retry]);

  const showPage = (next: number) => {
    setResult(undefined);
    setListError('');
    setPage(next);
    if (next === page) setRetry((version) => version + 1);
  };

  const changePromotion = async (id: string | null) => {
    if (saving || disabled) return;
    if (quote.valid_until && Date.parse(quote.valid_until) <= Date.now()) {
      setWriteError('Báo giá đã hết hiệu lực. Hãy kiểm tra lại bản nháp trên Sales.');
      return;
    }
    setSaving(true);
    setWriteError('');
    try {
      await onChange(id);
      showPage(0);
    } catch (error) {
      const serverMessage = error instanceof Error ? error.message : 'Chưa cập nhật được khuyến mãi.';
      setWriteError(error instanceof ApiRequestError && error.status === 422
        ? `Sales chưa cho áp dụng thay đổi này. ${serverMessage}` : serverMessage);
    } finally {
      setSaving(false);
    }
  };

  if (!quote.promotion_id && quote.discount_amount > 0) {
    return <Text style={[styles.note, { color: theme.muted }]}>Báo giá có chiết khấu nhập tay. Sales chỉ áp khuyến mãi khi không có chiết khấu nhập tay.</Text>;
  }

  const busy = disabled || saving;
  const open = page > 0;
  const value = (item: SalesPromotion) => item.discountType === 'PERCENT'
    ? `${decimal.format(item.discountValue)}%` : money.format(item.discountValue);

  return (
    <View style={styles.section}>
      <Text style={[styles.heading, { color: theme.ink }]}>Khuyến mãi</Text>
      <View style={styles.actions}>
        <Pressable style={styles.button} accessibilityRole="button" accessibilityState={{ expanded: open, disabled: busy }}
          disabled={busy} onPress={() => { setWriteError(''); showPage(open ? 0 : 1); }}>
          <Text style={[styles.link, { color: theme.interactiveAccent }]}>{open ? 'Đóng danh sách' : quote.promotion_id ? 'Đổi khuyến mãi' : 'Chọn khuyến mãi'}</Text>
        </Pressable>
        {quote.promotion_id && (
          <Pressable style={styles.button} accessibilityRole="button" disabled={busy} onPress={() => void changePromotion(null)}>
            <Text style={[styles.link, { color: theme.interactiveAccent }]}>Gỡ khuyến mãi</Text>
          </Pressable>
        )}
        {saving && <ActivityIndicator accessibilityLabel="Đang cập nhật báo giá" color={theme.interactiveAccent} />}
      </View>
      {writeError !== '' && <Text style={[styles.note, { color: theme.muted }]} accessibilityLiveRegion="polite">{writeError}</Text>}
      {open && (
        <View style={styles.list}>
          {listError ? (
            <>
              <Text style={[styles.note, { color: theme.muted }]} accessibilityLiveRegion="polite">{listError}</Text>
              <Pressable style={styles.button} accessibilityRole="button" onPress={() => showPage(page)}>
                <Text style={[styles.link, { color: theme.interactiveAccent }]}>Tải lại khuyến mãi</Text>
              </Pressable>
            </>
          ) : !result ? <ActivityIndicator accessibilityLabel="Đang tải khuyến mãi" color={theme.interactiveAccent} /> : (
            <>
              {result.items.length === 0 && <Text style={[styles.note, { color: theme.muted }]}>Trang này không có chương trình đang hiệu lực.</Text>}
              {result.items.map((item) => {
                const applied = quote.promotion_id === item.id;
                return (
                  <Pressable key={item.id} style={[styles.option, { borderColor: theme.border }]} accessibilityRole="button"
                    accessibilityLabel={`Áp dụng ${item.promotionName}`} accessibilityState={{ disabled: busy || applied }}
                    disabled={busy || applied} onPress={() => void changePromotion(item.id)}>
                    <Text style={[styles.link, { color: theme.interactiveAccent }]}>{item.promotionName}</Text>
                    <Text style={[styles.note, { color: theme.muted }]}>{item.promotionCode} · {applied ? 'Đang áp dụng' : value(item)}</Text>
                  </Pressable>
                );
              })}
              {(result.totalPages > 1 || page > 1) && (
                <PaginationBar
                  page={page}
                  totalPages={Math.max(result.totalPages, page)}
                  disabled={busy}
                  onChangePage={showPage}
                />
              )}
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.sm },
  heading: { ...TYPOGRAPHY.h3, color: COLORS.ink },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: SPACING.md },
  button: { minHeight: 44, justifyContent: 'center' },
  link: { color: COLORS.peacock, fontFamily: FONTS.bold, fontSize: 14 },
  note: { ...TYPOGRAPHY.caption, color: COLORS.muted },
  list: { gap: SPACING.xs },
  option: { minHeight: 48, justifyContent: 'center', paddingVertical: SPACING.sm, borderTopWidth: 1, borderColor: COLORS.border },
});
