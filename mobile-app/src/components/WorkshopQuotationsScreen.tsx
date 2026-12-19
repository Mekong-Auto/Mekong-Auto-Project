import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { workshopIntakeService, type WorkshopJobCard, type WorkshopServiceQuotation } from '../services/workshopIntakeService';
import { AUTOMOTIVE, COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { EmptyStateCard } from './EmptyStateCard';
import { MotionPressable } from './MotionPrimitives';

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const statusLabel: Record<string, string> = {
  DRAFT: 'Bản nháp',
  SENT_TO_CUSTOMER: 'Đã gửi khách',
  APPROVED: 'Khách đã duyệt',
  PARTIALLY_APPROVED: 'Duyệt một phần',
  REJECTED: 'Khách từ chối',
};
const labelForStatus = (status: string) => Object.hasOwn(statusLabel, status) ? statusLabel[status] : status;

type LoadResult = { state: 'loading' } | { state: 'failed'; message: string }
  | { state: 'loaded'; quotes: WorkshopServiceQuotation[] };

function formatDate(value?: string | null) {
  if (!value) return undefined;
  const timestamp = Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}+07:00`);
  return Number.isFinite(timestamp) ? dateTime.format(timestamp) : undefined;
}

export function WorkshopQuotationsScreen({ card, onClose }: {
  card: Pick<WorkshopJobCard, 'id' | 'jobCardNumber'>;
  onClose: () => void;
}) {
  const [result, setResult] = useState<LoadResult>({ state: 'loading' });
  const [request, setRequest] = useState(0);
  const [selectedId, setSelectedId] = useState<string>();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const selected = result.state === 'loaded' ? result.quotes.find((quote) => quote.id === selectedId) : undefined;

  useEffect(() => {
    const controller = new AbortController();
    void workshopIntakeService.getJobCardQuotations(card.id, controller.signal).then((quotes) => {
      if (!controller.signal.aborted) setResult({ state: 'loaded', quotes });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ state: 'failed',
        message: error instanceof Error ? error.message : 'Không tải được báo giá Workshop.' });
    });
    return () => controller.abort();
  }, [card.id, request]);

  const goBack = selected ? () => {
    if (sending) return;
    setSendError(null);
    setSelectedId(undefined);
  } : onClose;

  function reload() {
    if (sending) return;
    setSendError(null);
    setSelectedId(undefined);
    setResult({ state: 'loading' });
    setRequest((current) => current + 1);
  }

  async function handleSendQuotation(quote: WorkshopServiceQuotation) {
    if (sending || quote.status !== 'DRAFT') return;
    setSending(true);
    setSendError(null);
    try {
      const updated = await workshopIntakeService.sendJobCardQuotation(quote.id, card.id);
      setResult((current) => {
        if (current.state !== 'loaded') return current;
        return {
          state: 'loaded',
          quotes: current.quotes.map((item) =>
            item.id === updated.id
              ? updated
              : updated.current
              ? { ...item, current: false }
              : item,
          ),
        };
      });
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'Không gửi được báo giá cho khách hàng.');
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal visible animationType="slide" onRequestClose={goBack}>
      <SafeAreaView style={styles.screen} accessibilityViewIsModal>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel={selected ? 'Về danh sách báo giá' : 'Đóng báo giá dịch vụ'}
            onPress={goBack} style={styles.iconButton}>
            <Ionicons name={selected ? 'chevron-back' : 'close'} size={23} color={AUTOMOTIVE.midnight} />
          </Pressable>
          <View style={styles.headerText}>
            <Text accessibilityRole="header" style={styles.title}>{selected ? 'Chi tiết báo giá' : 'Báo giá dịch vụ'}</Text>
            <Text selectable style={styles.secondary}>{card.jobCardNumber}</Text>
          </View>
          {!selected && <Pressable accessibilityRole="button" accessibilityLabel="Tải lại báo giá"
            disabled={result.state === 'loading'} onPress={reload} style={styles.iconButton}>
            <Ionicons name="refresh" size={19} color={COLORS.ink} />
          </Pressable>}
        </View>
        <ScrollView key={selected?.id ?? 'list'} contentContainerStyle={styles.content}>
          {result.state === 'loading' && (
            <View style={styles.loadingWrap}>
              <ActivityIndicator accessibilityLabel="Đang tải báo giá" color={COLORS.peacock} />
              <Text style={styles.secondary}>Đang tải danh sách báo giá từ Workshop…</Text>
            </View>
          )}
          {result.state === 'failed' && (
            <EmptyStateCard
              illustration="workshop"
              title="Không tải được báo giá dịch vụ"
              description={result.message}
              actionLabel="Thử lại"
              actionIcon="refresh-outline"
              onAction={reload}
            />
          )}
          {result.state === 'loaded' && result.quotes.length === 0 && (
            <EmptyStateCard
              illustration="workshop"
              title="Chưa có báo giá cho phiếu này"
              description="Cố vấn hoặc Quản đốc cần lập báo giá trên Web Portal Mekong Auto sau khi thêm hạng mục. Hoàn tất xong, bấm Tải lại để kiểm tra và gửi khách ngay tại đây."
              actionLabel="Tải lại báo giá"
              actionIcon="refresh-outline"
              onAction={reload}
            />
          )}
          {result.state === 'loaded' && !selected && result.quotes.map((quote) => (
            <Pressable key={quote.id} accessibilityRole="button" onPress={() => setSelectedId(quote.id)}
              style={({ pressed }) => [styles.panel, styles.listRow, pressed && styles.pressed]}>
              <View style={styles.headerText}>
                <Text style={styles.subtitle}>Phiên bản {quote.quotationVersion}{quote.current ? ' · Hiện tại' : ''}</Text>
                <Text style={styles.secondary}>{labelForStatus(quote.status)}</Text>
              </View>
              <Text style={styles.amount}>{money.format(quote.grandTotal)}</Text>
              <Ionicons name="chevron-forward" size={17} color={AUTOMOTIVE.steel} />
            </Pressable>
          ))}
          {selected && (
            <QuotationDetail
              quote={selected}
              sending={sending}
              sendError={sendError}
              onSend={selected.status === 'DRAFT' ? () => void handleSendQuotation(selected) : undefined}
            />
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function QuotationDetail({
  quote,
  sending,
  sendError,
  onSend,
}: {
  quote: WorkshopServiceQuotation;
  sending: boolean;
  sendError: string | null;
  onSend?: () => void;
}) {
  const dates = [
    ['Lập báo giá', formatDate(quote.createdAt)],
    ['Gửi khách', formatDate(quote.sentAt)],
    ['Khách duyệt', formatDate(quote.customerApprovedAt)],
    ['Khách từ chối', formatDate(quote.customerRejectedAt)],
    ['Giữ phụ tùng', formatDate(quote.partsReservedAt)],
  ] as const;
  return (
    <>
      <View style={styles.panel}>
        <Text style={styles.subtitle}>Phiên bản {quote.quotationVersion} · {labelForStatus(quote.status)}</Text>
        <DetailRow label="Tiền công" value={money.format(quote.totalLaborCost)} />
        <DetailRow label="Phụ tùng" value={money.format(quote.totalPartsCost)} />
        {(quote.totalInspectionFee ?? 0) > 0 && (
          <DetailRow label="Phí kiểm tra" value={money.format(quote.totalInspectionFee ?? 0)} />
        )}
        <DetailRow
          label={
            typeof quote.taxRate === 'number'
              ? `Thuế (${Math.round(quote.taxRate * 100)}%)`
              : 'Thuế'
          }
          value={money.format(quote.taxAmount)}
        />
        <DetailRow label="Tổng tiền" value={money.format(quote.grandTotal)} />
        {sendError && (
          <Text accessibilityLiveRegion="polite" style={styles.sendErrorText}>
            {sendError}
          </Text>
        )}
        {onSend && (
          <MotionPressable
            haptic="medium"
            accessibilityRole="button"
            accessibilityLabel="Gửi báo giá cho khách hàng"
            accessibilityState={{ busy: sending, disabled: sending }}
            disabled={sending}
            onPress={onSend}
            contentStyle={[styles.sendButton, sending && styles.sendButtonDisabled]}
          >
            {sending ? (
              <ActivityIndicator size="small" color={COLORS.white} />
            ) : (
              <>
                <Ionicons name="paper-plane-outline" size={16} color={COLORS.white} accessible={false} />
                <Text style={styles.sendButtonText}>Gửi báo giá cho khách</Text>
              </>
            )}
          </MotionPressable>
        )}
      </View>
      {(quote.parts === null || quote.parts.length > 0) && (
        <View style={styles.panel}>
          <Text style={styles.subtitle}>Chi tiết phụ tùng</Text>
          {quote.parts?.map((part, index) => (
            <View key={`${part.partNumber}-${index}`} style={styles.partRow}>
              <Text style={styles.subtitle}>{part.partName || part.partNumber}</Text>
              <Text style={styles.secondary}>{part.partNumber} · {part.quantity} × {money.format(part.unitPrice)}</Text>
            </View>
          )) ?? <Text style={styles.secondary}>Workshop chưa có chi tiết phụ tùng cho báo giá này.</Text>}
        </View>
      )}
      {(dates.some(([, time]) => time) || quote.rejectionReason) && (
        <View style={styles.panel}>
          <Text style={styles.subtitle}>Quá trình xử lý</Text>
          {dates.map(([label, time]) => time ? <DetailRow key={label} label={label} value={time} /> : null)}
          {quote.rejectionReason && <DetailRow label="Lý do từ chối" value={quote.rejectionReason} />}
        </View>
      )}
    </>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return <View style={styles.detailRow}><Text style={styles.secondary}>{label}</Text><Text style={styles.amount}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: AUTOMOTIVE.canvas },
  header: {
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: AUTOMOTIVE.border,
  },
  headerText: { flex: 1 },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { gap: SPACING.md, padding: SPACING.lg },
  loadingWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: SPACING.xxl, gap: SPACING.sm },
  title: { ...TYPOGRAPHY.h2, color: AUTOMOTIVE.midnight },
  subtitle: { ...TYPOGRAPHY.bodyBold, color: AUTOMOTIVE.midnight },
  secondary: { ...TYPOGRAPHY.caption, color: AUTOMOTIVE.steel },
  amount: { ...TYPOGRAPHY.bodyBold, color: AUTOMOTIVE.midnight, textAlign: 'right', flexShrink: 1 },
  panel: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: AUTOMOTIVE.border,
    padding: SPACING.lg, gap: SPACING.md },
  listRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center' },
  detailRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: SPACING.md },
  partRow: { borderTopWidth: 1, borderColor: AUTOMOTIVE.border, paddingTop: SPACING.sm },
  pressed: { backgroundColor: AUTOMOTIVE.active },
  sendErrorText: { ...TYPOGRAPHY.caption, color: COLORS.error },
  sendButton: {
    marginTop: SPACING.xs,
    minHeight: 46,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.peacock,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
  },
  sendButtonDisabled: { opacity: 0.65 },
  sendButtonText: { ...TYPOGRAPHY.bodyBold, color: COLORS.white },
});
