import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  formatSalesError,
  isPromotionApplicableToVariant,
  salesService,
  type SalesPromotion,
  type SalesQuotationRecord,
} from '../services/salesService';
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
      if (!controller.signal.aborted) {
        setListError(formatSalesError(error, 'Chưa tải được khuyến mãi.'));
      }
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
      setWriteError('Báo giá đã hết hiệu lực. Vui lòng kiểm tra lại bản nháp.');
      return;
    }
    setSaving(true);
    setWriteError('');
    try {
      await onChange(id);
      showPage(0);
    } catch (error) {
      setWriteError(formatSalesError(error, 'Chưa cập nhật được khuyến mãi.'));
    } finally {
      setSaving(false);
    }
  };

  if (!quote.promotion_id && quote.discount_amount > 0) {
    return <Text style={[styles.note, { color: theme.muted }]}>Báo giá đang có chiết khấu nhập tay nên chưa áp dụng thêm khuyến mãi.</Text>;
  }

  const busy = disabled || saving;
  const open = page > 0;
  const value = (item: SalesPromotion) => {
    if (item.discountType === 'PERCENT') {
      const pct = `${decimal.format(item.discountValue)}%`;
      return item.terms?.maxDiscount != null
        ? `${pct} (tối đa ${money.format(item.terms.maxDiscount)})`
        : pct;
    }
    return money.format(item.discountValue);
  };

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
              {[...result.items]
                .sort((a, b) => {
                  const aOk = isPromotionApplicableToVariant(a, quote.variant_id) ? 1 : 0;
                  const bOk = isPromotionApplicableToVariant(b, quote.variant_id) ? 1 : 0;
                  return bOk - aOk;
                })
                .map((item) => {
                  const applied = quote.promotion_id === item.id;
                  const applicable = isPromotionApplicableToVariant(item, quote.variant_id);
                  const optionDisabled = busy || applied || !applicable;
                  return (
                    <Pressable
                      key={item.id}
                      style={[
                        styles.option,
                        { borderColor: theme.border },
                        !applicable && styles.optionDisabled,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Áp dụng ${item.promotionName}`}
                      accessibilityState={{ disabled: optionDisabled }}
                      disabled={optionDisabled}
                      onPress={() => void changePromotion(item.id)}
                    >
                      <Text style={[styles.link, { color: applicable ? theme.interactiveAccent : theme.muted }]}>
                        {item.promotionName}
                      </Text>
                      <Text style={[styles.note, { color: theme.muted }]}>
                        {item.promotionCode} · {applied ? 'Đang áp dụng' : !applicable ? 'Không áp dụng cho phiên bản xe này' : value(item)}
                      </Text>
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
  optionDisabled: { opacity: 0.55 },
});
