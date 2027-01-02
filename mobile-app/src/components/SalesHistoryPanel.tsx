import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { COLORS, FONTS, MOTION, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { EmptyStateCard } from './EmptyStateCard';
import type { LuxuryReceiptData } from './LuxuryModal';
import { RoleSkeletonCard } from './RoleSkeletonCard';
import { useRoleTheme } from '../theme/RoleThemeContext';
import {
  classifyScheduleBucket,
  parseScheduleTimestamp,
  type ScheduleBucket,
} from '../utils/staffQuickActions';

type HistoryItem = {
  receipt: LuxuryReceiptData;
  summary: string;
  scheduledAt?: string | null;
  badgeTone?: 'default' | 'warning' | 'danger' | 'success';
  callout?: {
    tone: 'warning' | 'error' | 'info';
    title: string;
    message: string;
  };
  onOpenLicense?: () => void;
  openingLicense?: boolean;
  licenseNotice?: string;
  onEdit?: () => void;
  editLabel?: string;
  onSubmit?: () => void;
  promotionActions?: ReactNode;
  extraActions?: ReactNode;
};

type Props = {
  title?: string;
  detailTitle: string;
  emptyMessage: string;
  items: HistoryItem[];
  error: string | null;
  loading?: boolean;
  submitting?: boolean;
  timelineMode?: boolean;
  onRetry: () => void;
  onNavigate: () => void;
};

const BUCKET_LABELS: Record<ScheduleBucket, string> = {
  TODAY: 'Hôm nay',
  UPCOMING: 'Sắp tới',
  PAST: 'Đã qua',
};

const searchableText = (value: string) => value.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

export function SalesHistoryPanel({
  title, detailTitle, emptyMessage, items, error, loading, submitting, timelineMode = false, onRetry, onNavigate,
}: Props) {
  const theme = useRoleTheme();
  const [query, setQuery] = useState('');
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [referenceNowMs] = useState(() => Date.now());
  const item = items.find(({ receipt }) => receipt.code === openCode);

  function selectRecord(code: string | null) {
    Keyboard.dismiss();
    setOpenCode(code);
    onNavigate();
  }

  const badgeColorFor = (tone?: HistoryItem['badgeTone']) => {
    if (tone === 'warning') return theme.warning;
    if (tone === 'danger') return theme.error;
    if (tone === 'success') return theme.success;
    return theme.primaryDark;
  };

  if (item) {
    const { receipt: detail, onOpenLicense, openingLicense, licenseNotice } = item;
    const calloutColors = item.callout
      ? item.callout.tone === 'error'
        ? { bg: theme.errorSoft, border: theme.errorBg, ink: theme.error, icon: 'alert-circle-outline' as const }
        : item.callout.tone === 'warning'
        ? { bg: theme.warningSoft, border: theme.warningBg, ink: theme.warning, icon: 'create-outline' as const }
        : { bg: theme.soft, border: theme.border, ink: theme.primaryDark, icon: 'information-circle-outline' as const }
      : null;
    return (
      <View style={[styles.panel, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }]}>
        <TouchableOpacity style={styles.inlineButton} onPress={() => selectRecord(null)} accessibilityRole="button">
          <Ionicons name="chevron-back" size={18} color={theme.interactiveAccent} />
          <Text style={[styles.link, { color: theme.interactiveAccent }]}>Về danh sách</Text>
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.ink }]} accessibilityRole="header">{detailTitle}</Text>
        <View style={styles.recordHeader}>
          <Text selectable style={[styles.code, { color: theme.ink }]}>{detail.code}</Text>
          {detail.badgeText && (
            <Text style={[styles.statusLabel, { color: badgeColorFor(item.badgeTone) }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
              {detail.badgeText}
            </Text>
          )}
        </View>
        {item.callout && calloutColors && (
          <View
            style={[
              styles.calloutBox,
              { backgroundColor: calloutColors.bg, borderColor: calloutColors.border },
            ]}
          >
            <View style={styles.calloutHeader}>
              <Ionicons name={calloutColors.icon} size={16} color={calloutColors.ink} accessible={false} />
              <Text style={[styles.calloutTitle, { color: calloutColors.ink }]}>{item.callout.title}</Text>
            </View>
            <Text style={[styles.calloutMessage, { color: theme.ink }]}>{item.callout.message}</Text>
          </View>
        )}
        <View style={[styles.detailRow, { borderTopColor: theme.line }]}>
          <Text style={[styles.detailLabel, { color: theme.muted }]}>{detail.primaryLabel}</Text>
          <Text style={[styles.detailValue, { color: theme.ink }]}>{detail.primaryValue}</Text>
        </View>
        {detail.rows.map((row) => (
          <View key={row.label} style={[styles.detailRow, { borderTopColor: theme.line }]}>
            <Text style={[styles.detailLabel, { color: theme.muted }]}>{row.label}</Text>
            <Text style={[styles.detailValue, { color: theme.ink }, row.highlight && { color: theme.primaryDark, fontFamily: FONTS.bold }]}>{row.value}</Text>
          </View>
        ))}
        {onOpenLicense && (
          <TouchableOpacity
            style={styles.inlineButton}
            onPress={onOpenLicense}
            disabled={openingLicense}
            accessibilityRole="button"
            accessibilityState={{ busy: openingLicense, disabled: openingLicense }}
          >
            {openingLicense
              ? <ActivityIndicator size="small" color={theme.interactiveAccent} />
              : <Ionicons name="image-outline" size={18} color={theme.interactiveAccent} />}
            <Text style={[styles.link, { color: theme.interactiveAccent }]}>{openingLicense ? 'Đang mở ảnh…' : 'Xem ảnh bằng lái'}</Text>
          </TouchableOpacity>
        )}
        {licenseNotice && <Text style={[styles.caption, { color: theme.muted }]}>{licenseNotice}</Text>}
        {detail.timestamp && <Text style={[styles.caption, { color: theme.muted }]}>Tạo lúc {detail.timestamp}</Text>}
        {item.promotionActions}
        {item.extraActions}
        {(item.onEdit || item.onSubmit) && (
          <View style={styles.detailActionRow}>
            {item.onEdit && (
              <TouchableOpacity
                style={styles.inlineButton}
                onPress={() => {
                  selectRecord(null);
                  item.onEdit?.();
                }}
                disabled={loading || submitting || Boolean(error)}
                accessibilityRole="button"
                accessibilityState={{ disabled: loading || submitting || Boolean(error) }}
              >
                <Ionicons name="create-outline" size={17} color={theme.interactiveAccent} />
                <Text style={[styles.link, { color: theme.interactiveAccent }]}>
                  {item.editLabel ?? 'Chỉnh sửa bản nháp'}
                </Text>
              </TouchableOpacity>
            )}
            {item.onSubmit && (
              <TouchableOpacity
                style={styles.inlineButton}
                onPress={item.onSubmit}
                disabled={loading || submitting || Boolean(error)}
                accessibilityRole="button"
                accessibilityState={{ disabled: loading || submitting || Boolean(error), busy: submitting }}
              >
                {submitting && <ActivityIndicator size="small" color={theme.ink} />}
                <Text style={[styles.link, { color: theme.interactiveAccent }]}>Gửi duyệt báo giá</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  }

  const match = searchableText(query.trim());
  const filtered = items.filter(({ receipt, summary }) =>
    searchableText(`${receipt.code} ${receipt.primaryValue} ${summary}`).includes(match)
  );
  return (
    <View style={[styles.panel, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }]}>
      {!!title && <Text style={[styles.title, { color: theme.ink }]} accessibilityRole="header">{title}</Text>}
      {loading ? (
        <RoleSkeletonCard variant="list" count={3} label="Đang tải lịch sử" />
      ) : error ? (
        <>
          <Text style={[styles.caption, { color: theme.muted }]} accessibilityLiveRegion="polite">{error}</Text>
          <TouchableOpacity style={styles.inlineButton} onPress={onRetry} accessibilityRole="button">
            <Text style={[styles.link, { color: theme.interactiveAccent }]}>Thử lại</Text>
          </TouchableOpacity>
        </>
      ) : items.length === 0 ? (
        <EmptyStateCard
          compact
          illustration="history"
          title="Chưa có phiếu nào"
          description={emptyMessage}
        />
      ) : (
        <>
          <TextInput
            style={[styles.search, { backgroundColor: theme.canvas, color: theme.ink, borderColor: theme.border }]}
            value={query}
            onChangeText={setQuery}
            placeholder="Tìm tên khách hoặc mã phiếu"
            placeholderTextColor={theme.muted}
            accessibilityLabel="Tìm tên khách hoặc mã phiếu"
            returnKeyType="search"
          />
          {filtered.length === 0 && <Text style={[styles.caption, { color: theme.muted }]}>Không tìm thấy phiếu phù hợp.</Text>}
          {timelineMode ? (() => {
            const parsed = filtered.map((entry) => {
              const ts = parseScheduleTimestamp(entry.scheduledAt);
              const meta = ts !== null ? classifyScheduleBucket(ts, referenceNowMs) : null;
              return { entry, ts, meta };
            });
            const hasAnyDate = parsed.some((p) => p.ts !== null);
            if (!hasAnyDate) {
              return filtered.map(({ receipt, summary }, idx) => (
                <TouchableOpacity
                  key={receipt.code}
                  style={[styles.listRow, idx > 0 && { borderTopWidth: 1, borderTopColor: theme.line }]}
                  onPress={() => selectRecord(receipt.code)}
                  accessibilityRole="button"
                  accessibilityLabel={`Xem phiếu ${receipt.code} của ${receipt.primaryValue}`}
                >
                  <View style={styles.itemContent}>
                    <View style={styles.recordHeader}>
                      <Text style={[styles.customer, { color: theme.ink }]}>{receipt.primaryValue}</Text>
                      {receipt.badgeText && (
                        <Text style={[styles.statusLabel, { color: theme.primaryDark }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
                          {receipt.badgeText}
                        </Text>
                      )}
                    </View>
                    <Text style={[styles.caption, { color: theme.muted }]}>{summary}</Text>
                    <Text style={[styles.listCode, { color: theme.muted }]}>{receipt.code}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={theme.muted} />
                </TouchableOpacity>
              ));
            }

            // Pick earliest upcoming candidate to highlight as "Sắp tới"
            let nextCode: string | null = null;
            let nextTs = Number.POSITIVE_INFINITY;
            for (const p of parsed) {
              if (p.ts !== null && p.meta?.isNextCandidate && p.ts < nextTs) {
                nextTs = p.ts;
                nextCode = p.entry.receipt.code;
              }
            }

            const buckets: ScheduleBucket[] = ['TODAY', 'UPCOMING', 'PAST'];
            return buckets.map((bucketKey) => {
              const group = parsed
                .filter((p) => (p.meta?.bucket ?? 'PAST') === bucketKey)
                .sort((a, b) => {
                  const ta = a.ts ?? 0;
                  const tb = b.ts ?? 0;
                  return bucketKey === 'PAST' ? tb - ta : ta - tb;
                });
              if (group.length === 0) return null;

              return (
                <View key={bucketKey} style={styles.timelineGroup}>
                  <View style={styles.timelineGroupHeader}>
                    <Text style={[styles.timelineGroupTitle, { color: bucketKey === 'TODAY' ? theme.interactiveAccent : theme.muted }]}>
                      {BUCKET_LABELS[bucketKey]}
                    </Text>
                    <Text style={[styles.timelineGroupCount, { color: theme.muted }]}>
                      {group.length} lịch
                    </Text>
                  </View>
                  {group.map(({ entry, meta }, idx) => {
                    const isNext = entry.receipt.code === nextCode;
                    const isLast = idx === group.length - 1;
                    return (
                      <View key={entry.receipt.code} style={styles.timelineRow}>
                        <View style={styles.timelineTimeCol}>
                          <Text
                            style={[
                              styles.timelineTimeText,
                              { color: isNext ? theme.interactiveAccent : theme.ink },
                            ]}
                          >
                            {meta?.timeLabel ?? '--:--'}
                          </Text>
                          {bucketKey !== 'TODAY' && meta?.dateLabel && (
                            <Text style={[styles.timelineDateText, { color: theme.muted }]}>
                              {meta.dateLabel}
                            </Text>
                          )}
                          {isNext && (
                            <Text style={[styles.timelineNextTag, { color: theme.success }]}>
                              Sắp tới
                            </Text>
                          )}
                        </View>

                        <View style={styles.timelineAxisCol}>
                          <View
                            style={[
                              styles.timelineDot,
                              isNext
                                ? { backgroundColor: theme.interactiveAccent, borderColor: theme.soft, borderWidth: 3 }
                                : { backgroundColor: theme.accent, borderColor: theme.surface, borderWidth: 1.5 },
                            ]}
                          />
                          {!isLast && (
                            <View style={[styles.timelineLine, { backgroundColor: theme.border }]} />
                          )}
                        </View>

                        <TouchableOpacity
                          style={[
                            styles.timelineRowCard,
                            isNext
                              ? [styles.timelineRowCardNext, { backgroundColor: theme.soft }]
                              : !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.line },
                          ]}
                          onPress={() => selectRecord(entry.receipt.code)}
                          accessibilityRole="button"
                          accessibilityLabel={`Xem phiếu ${entry.receipt.code} của ${entry.receipt.primaryValue}`}
                        >
                          <View style={styles.itemContent}>
                            <View style={styles.recordHeader}>
                              <Text style={[styles.customer, { color: theme.ink }]}>{entry.receipt.primaryValue}</Text>
                              {entry.receipt.badgeText && (
                                <Text
                                  style={[styles.statusLabel, { color: theme.primaryDark }]}
                                  maxFontSizeMultiplier={MOTION.maxFontScale}
                                >
                                  {entry.receipt.badgeText}
                                </Text>
                              )}
                            </View>
                            <Text style={[styles.caption, { color: theme.muted }]}>{entry.summary}</Text>
                            <Text style={[styles.listCode, { color: theme.muted }]}>{entry.receipt.code}</Text>
                          </View>
                          <Ionicons name="chevron-forward" size={16} color={theme.muted} />
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              );
            });
          })() : filtered.map(({ receipt, summary, badgeTone, callout }, idx) => (
            <TouchableOpacity
              key={receipt.code}
              style={[styles.listRow, idx > 0 && { borderTopWidth: 1, borderTopColor: theme.line }]}
              onPress={() => selectRecord(receipt.code)}
              accessibilityRole="button"
              accessibilityLabel={`Xem phiếu ${receipt.code} của ${receipt.primaryValue}`}
            >
              <View style={styles.itemContent}>
                <View style={styles.recordHeader}>
                  <Text style={[styles.customer, { color: theme.ink }]}>{receipt.primaryValue}</Text>
                  {receipt.badgeText && (
                    <Text style={[styles.statusLabel, { color: badgeColorFor(badgeTone) }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
                      {receipt.badgeText}
                    </Text>
                  )}
                </View>
                <Text style={[styles.caption, { color: theme.muted }]}>{summary}</Text>
                {callout && (
                  <Text
                    style={[
                      styles.calloutPreview,
                      { color: callout.tone === 'error' ? theme.error : theme.warning },
                    ]}
                    numberOfLines={2}
                  >
                    {callout.title}: {callout.message}
                  </Text>
                )}
                <Text style={[styles.listCode, { color: theme.muted }]}>{receipt.code}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.muted} />
            </TouchableOpacity>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: COLORS.surfaceGlass,
    borderColor: COLORS.surfaceGlassBorder,
    borderWidth: 1,
    borderRadius: RADIUS.card,
    padding: SPACING.lg,
    gap: SPACING.sm,
    ...SHADOWS.card,
  },
  title: { ...TYPOGRAPHY.h2, color: COLORS.ink },
  inlineButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 44, gap: SPACING.xs },
  link: { color: COLORS.peacock, fontFamily: FONTS.bold },
  search: {
    backgroundColor: COLORS.mist, color: COLORS.text, minHeight: 46,
    paddingHorizontal: SPACING.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.line,
    marginBottom: SPACING.xs,
  },
  listRow: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingVertical: SPACING.md,
  },
  itemContent: { flex: 1, gap: 3 },
  recordHeader: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
    columnGap: SPACING.sm, rowGap: 2,
  },
  code: { flexShrink: 1, color: COLORS.text, fontFamily: FONTS.bold, fontSize: 14, fontVariant: ['tabular-nums'] },
  listCode: { color: COLORS.muted, fontFamily: FONTS.medium, fontSize: 12, lineHeight: 18, fontVariant: ['tabular-nums'] },
  statusLabel: {
    fontSize: 11.5,
    fontFamily: FONTS.bold,
    letterSpacing: 0.2,
  },
  customer: { flexShrink: 1, color: COLORS.navy, fontFamily: FONTS.bold, fontSize: 15.5 },
  caption: { color: COLORS.muted, fontFamily: FONTS.medium, fontSize: 13, lineHeight: 19, fontVariant: ['tabular-nums'] },
  detailRow: { paddingTop: SPACING.md, gap: SPACING.xs, borderTopColor: COLORS.line, borderTopWidth: 1 },
  detailLabel: { color: COLORS.muted, fontFamily: FONTS.medium, fontSize: 13 },
  detailValue: { color: COLORS.text, fontSize: 15, fontFamily: FONTS.semibold },
  detailActionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: SPACING.lg, rowGap: SPACING.xs },
  calloutBox: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  calloutHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  calloutTitle: { fontFamily: FONTS.bold, fontSize: 13 },
  calloutMessage: { fontFamily: FONTS.medium, fontSize: 13.5, lineHeight: 19 },
  calloutPreview: { fontFamily: FONTS.semibold, fontSize: 12.5, lineHeight: 18 },
  timelineGroup: { gap: SPACING.xs, marginTop: SPACING.xs },
  timelineGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
    marginBottom: 4,
  },
  timelineGroupTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 11.5,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  timelineGroupCount: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  timelineTimeCol: {
    width: 48,
    alignItems: 'flex-end',
    paddingTop: 6,
  },
  timelineTimeText: {
    fontFamily: FONTS.extraBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  timelineDateText: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  timelineNextTag: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    marginTop: 2,
  },
  timelineAxisCol: {
    width: 14,
    alignItems: 'center',
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 9,
  },
  timelineLine: {
    width: 1.5,
    flex: 1,
    marginVertical: 4,
    borderRadius: 1,
  },
  timelineRowCard: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
    paddingHorizontal: 4,
    marginBottom: 2,
  },
  timelineRowCardNext: {
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    marginBottom: 6,
  },
});
