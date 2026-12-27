import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { workshopIntakeService, type WorkshopJobCard, type WorkshopServiceQuotation } from '../services/workshopIntakeService';
import { FONTS, MOTION, RADIUS, SPACING, TYPOGRAPHY, type RoleThemePalette } from '../theme/tokens';
import { useRoleTheme, useThemedColors, useThemedStyles, type ThemedColors } from '../theme/RoleThemeContext';
import { EmptyStateCard } from './EmptyStateCard';
import { useToast } from './LiquidToast';
import { MotionPressable } from './MotionPrimitives';
import { RoleSkeletonCard } from './RoleSkeletonCard';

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

function statusTone(status: string, COLORS: ThemedColors): { bg: string; color: string; stepIndex: number } {
  switch (status) {
    case 'APPROVED':
    case 'PARTIALLY_APPROVED':
      return { bg: COLORS.successSoft, color: COLORS.successStrong, stepIndex: 2 };
    case 'SENT_TO_CUSTOMER':
      return { bg: COLORS.seaGlassSoft, color: COLORS.peacockDark, stepIndex: 1 };
    case 'REJECTED':
      return { bg: COLORS.errorSoft, color: COLORS.error, stepIndex: 2 };
    default:
      return { bg: COLORS.warningSoft, color: COLORS.warning, stepIndex: 0 };
  }
}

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
  const theme = useRoleTheme();
  const COLORS = useThemedColors();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useToast();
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
      showToast(`Đã gửi báo giá phiên bản ${updated.quotationVersion} cho khách hàng`, 'success');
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
            <Ionicons name={selected ? 'chevron-back' : 'close'} size={23} color={theme.ink} />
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
            <RoleSkeletonCard variant="quotation" count={2} label="Đang tải báo giá từ Workshop" />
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
          {result.state === 'loaded' && !selected && result.quotes.map((quote) => {
            const tone = statusTone(quote.status, COLORS);
            return (
              <Pressable key={quote.id} accessibilityRole="button" onPress={() => setSelectedId(quote.id)}
                style={({ pressed }) => [styles.panel, styles.listRow, { borderColor: theme.line }, pressed && styles.pressed]}>
                <View style={styles.headerText}>
                  <Text style={styles.subtitle}>Phiên bản {quote.quotationVersion}{quote.current ? ' · Hiện tại' : ''}</Text>
                  <View style={[styles.statusBadgeInline, { backgroundColor: tone.bg }]}>
                    <Text style={[styles.statusBadgeText, { color: tone.color }]}>{labelForStatus(quote.status)}</Text>
                  </View>
                </View>
                <Text style={[styles.amount, styles.tabularAmount]}>{money.format(quote.grandTotal)}</Text>
                <Ionicons name="chevron-forward" size={17} color={theme.muted} />
              </Pressable>
            );
          })}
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
  const theme = useRoleTheme();
  const COLORS = useThemedColors();
  const styles = useThemedStyles(createStyles);
  const dates = [
    ['Lập báo giá', formatDate(quote.createdAt)],
    ['Gửi khách', formatDate(quote.sentAt)],
    ['Khách duyệt', formatDate(quote.customerApprovedAt)],
    ['Khách từ chối', formatDate(quote.customerRejectedAt)],
    ['Giữ phụ tùng', formatDate(quote.partsReservedAt)],
  ] as const;
  const tone = statusTone(quote.status, COLORS);
  const labor = Math.max(0, quote.totalLaborCost || 0);
  const parts = Math.max(0, quote.totalPartsCost || 0);
  const inspection = Math.max(0, quote.totalInspectionFee ?? 0);
  const tax = Math.max(0, quote.taxAmount || 0);
  const sumParts = Math.max(1, labor + parts + inspection + tax);
  const laborPct = Math.round((labor / sumParts) * 100);
  const partsPct = Math.round((parts / sumParts) * 100);
  const inspPct = Math.round((inspection / sumParts) * 100);
  const taxPct = Math.max(0, 100 - laborPct - partsPct - inspPct);

  const stepperItems = [
    { key: 'created', label: 'Lập giá', done: Boolean(quote.createdAt) || tone.stepIndex >= 0 },
    { key: 'sent', label: 'Gửi khách', done: Boolean(quote.sentAt) || tone.stepIndex >= 1 },
    {
      key: 'decision',
      label: quote.status === 'REJECTED' ? 'Từ chối' : 'Khách duyệt',
      done: Boolean(quote.customerApprovedAt || quote.customerRejectedAt) || tone.stepIndex >= 2,
      rejected: quote.status === 'REJECTED',
    },
    { key: 'parts', label: 'Giữ PT', done: Boolean(quote.partsReservedAt) },
  ];

  return (
    <>
      {/* #2 Showroom Hero Total + Cost Breakdown Bar */}
      <View style={styles.panel}>
        <View style={styles.heroTopRow}>
          <View style={styles.headerText}>
            <Text style={styles.secondary}>Phiên bản {quote.quotationVersion}{quote.current ? ' · Hiện tại' : ''}</Text>
            <Text style={[styles.heroTotal, styles.tabularAmount]} maxFontSizeMultiplier={1.2}>
              {money.format(quote.grandTotal)}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: tone.bg }]}>
            <Text style={[styles.statusBadgeText, { color: tone.color }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
              {labelForStatus(quote.status)}
            </Text>
          </View>
        </View>

        {quote.grandTotal > 0 && (
          <View style={styles.ratioBlock}>
            <View style={styles.ratioTrack}>
              {laborPct > 0 && <View style={[styles.ratioSegment, { flex: laborPct, backgroundColor: theme.interactiveAccent }]} />}
              {partsPct > 0 && <View style={[styles.ratioSegment, { flex: partsPct, backgroundColor: COLORS.accent }]} />}
              {inspPct > 0 && <View style={[styles.ratioSegment, { flex: inspPct, backgroundColor: COLORS.warningBright }]} />}
              {taxPct > 0 && <View style={[styles.ratioSegment, { flex: taxPct, backgroundColor: COLORS.seaGlass }]} />}
            </View>
            <View style={styles.ratioLegendRow}>
              <View style={styles.ratioLegendItem}>
                <View style={[styles.ratioDot, { backgroundColor: theme.interactiveAccent }]} />
                <Text style={styles.ratioLegendText}>Công {laborPct}%</Text>
              </View>
              <View style={styles.ratioLegendItem}>
                <View style={[styles.ratioDot, { backgroundColor: COLORS.accent }]} />
                <Text style={styles.ratioLegendText}>Phụ tùng {partsPct}%</Text>
              </View>
              {inspPct > 0 && (
                <View style={styles.ratioLegendItem}>
                  <View style={[styles.ratioDot, { backgroundColor: COLORS.warningBright }]} />
                  <Text style={styles.ratioLegendText}>Kiểm tra {inspPct}%</Text>
                </View>
              )}
              <View style={styles.ratioLegendItem}>
                <View style={[styles.ratioDot, { backgroundColor: COLORS.seaGlass }]} />
                <Text style={styles.ratioLegendText}>Thuế {taxPct}%</Text>
              </View>
            </View>
          </View>
        )}

        <View style={styles.stepperRow}>
          {stepperItems.map((step, idx) => (
            <View key={step.key} style={styles.stepperCol}>
              <View
                style={[
                  styles.stepperCircle,
                  step.done && {
                    backgroundColor: step.rejected ? COLORS.error : COLORS.peacock,
                    borderColor: step.rejected ? COLORS.error : COLORS.peacock,
                  },
                ]}
              >
                {step.done ? (
                  <Ionicons
                    name={step.rejected ? 'close' : 'checkmark'}
                    size={13}
                    color={step.rejected && theme.isDark ? '#1A0B0A' : COLORS.white}
                    accessible={false}
                  />
                ) : (
                  <Text style={styles.stepperNum}>{idx + 1}</Text>
                )}
              </View>
              <Text
                style={[
                  styles.stepperLabel,
                  step.done && { color: step.rejected ? COLORS.error : COLORS.ink, fontFamily: FONTS.bold },
                ]}
                numberOfLines={1}
              >
                {step.label}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.breakdownDivider} />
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
  const styles = useThemedStyles(createStyles);
  return <View style={styles.detailRow}><Text style={styles.secondary}>{label}</Text><Text style={styles.amount}>{value}</Text></View>;
}

const createStyles = (COLORS: ThemedColors, theme: RoleThemePalette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.canvas },
  header: {
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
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
  title: { ...TYPOGRAPHY.h2, color: theme.ink },
  subtitle: { ...TYPOGRAPHY.bodyBold, color: theme.ink },
  secondary: { ...TYPOGRAPHY.caption, color: theme.muted },
  amount: { ...TYPOGRAPHY.bodyBold, color: theme.ink, textAlign: 'right', flexShrink: 1 },
  panel: { backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: theme.border,
    padding: SPACING.lg, gap: SPACING.md },
  listRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center' },
  detailRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: SPACING.md },
  partRow: { borderTopWidth: 1, borderColor: theme.border, paddingTop: SPACING.sm },
  pressed: { backgroundColor: theme.softActive },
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
  tabularAmount: { fontVariant: ['tabular-nums'] },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  heroTotal: {
    fontFamily: FONTS.extraBold,
    fontSize: 25,
    lineHeight: 31,
    letterSpacing: -0.4,
    color: COLORS.ink,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  statusBadgeInline: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  statusBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  ratioBlock: {
    gap: 8,
  },
  ratioTrack: {
    height: 10,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 2,
    backgroundColor: COLORS.mist2,
  },
  ratioSegment: {
    height: '100%',
  },
  ratioLegendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  ratioLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  ratioDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
  },
  ratioLegendText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.muted,
    fontVariant: ['tabular-nums'],
  },
  stepperRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
    paddingTop: 4,
  },
  stepperCol: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
  },
  stepperCircle: {
    width: 24,
    height: 24,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperNum: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.muted,
  },
  stepperLabel: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.muted,
    textAlign: 'center',
  },
  breakdownDivider: {
    height: 1,
    backgroundColor: COLORS.line,
  },
});
