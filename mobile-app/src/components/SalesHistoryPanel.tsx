import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { AUTOMOTIVE, COLORS, FONTS, MOTION, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { EmptyStateCard } from './EmptyStateCard';
import type { LuxuryReceiptData } from './LuxuryModal';
import { SkeletonBox } from './MotionPrimitives';
import { useRoleTheme } from '../theme/RoleThemeContext';

type HistoryItem = {
  receipt: LuxuryReceiptData;
  summary: string;
  onOpenLicense?: () => void;
  openingLicense?: boolean;
  licenseNotice?: string;
  onSubmit?: () => void;
  promotionActions?: ReactNode;
  extraActions?: ReactNode;
};

type Props = {
  title: string;
  detailTitle: string;
  emptyMessage: string;
  items: HistoryItem[];
  error: string | null;
  loading?: boolean;
  submitting?: boolean;
  onRetry: () => void;
  onNavigate: () => void;
};

const searchableText = (value: string) => value.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

export function SalesHistoryPanel({
  title, detailTitle, emptyMessage, items, error, loading, submitting, onRetry, onNavigate,
}: Props) {
  const theme = useRoleTheme();
  const [query, setQuery] = useState('');
  const [openCode, setOpenCode] = useState<string | null>(null);
  const item = items.find(({ receipt }) => receipt.code === openCode);

  function selectRecord(code: string | null) {
    Keyboard.dismiss();
    setOpenCode(code);
    onNavigate();
  }

  if (item) {
    const { receipt: detail, onOpenLicense, openingLicense, licenseNotice } = item;
    return (
      <View style={[styles.panel, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }]}>
        <TouchableOpacity style={styles.inlineButton} onPress={() => selectRecord(null)} accessibilityRole="button">
          <Ionicons name="chevron-back" size={18} color={theme.primary} />
          <Text style={[styles.link, { color: theme.primary }]}>Về danh sách</Text>
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.ink }]} accessibilityRole="header">{detailTitle}</Text>
        <View style={styles.recordHeader}>
          <Text selectable style={[styles.code, { color: theme.ink }]}>{detail.code}</Text>
          {detail.badgeText && <Text style={[styles.badge, { color: theme.primaryDark, backgroundColor: theme.soft }]} maxFontSizeMultiplier={MOTION.maxFontScale}>{detail.badgeText}</Text>}
        </View>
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
              ? <ActivityIndicator size="small" color={theme.primary} />
              : <Ionicons name="image-outline" size={18} color={theme.primary} />}
            <Text style={[styles.link, { color: theme.primary }]}>{openingLicense ? 'Đang mở ảnh…' : 'Xem ảnh bằng lái'}</Text>
          </TouchableOpacity>
        )}
        {licenseNotice && <Text style={[styles.caption, { color: theme.muted }]}>{licenseNotice}</Text>}
        {detail.timestamp && <Text style={[styles.caption, { color: theme.muted }]}>Tạo lúc {detail.timestamp}</Text>}
        {item.promotionActions}
        {item.extraActions}
        {item.onSubmit && (
          <TouchableOpacity
            style={styles.inlineButton}
            onPress={item.onSubmit}
            disabled={loading || submitting || Boolean(error)}
            accessibilityRole="button"
            accessibilityState={{ disabled: loading || submitting || Boolean(error), busy: submitting }}
          >
            {submitting && <ActivityIndicator size="small" color={theme.ink} />}
            <Text style={[styles.link, { color: theme.primary }]}>Gửi duyệt báo giá</Text>
          </TouchableOpacity>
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
      <Text style={[styles.title, { color: theme.ink }]} accessibilityRole="header">{title}</Text>
      {loading ? (
        <View style={{ gap: SPACING.sm }} accessibilityRole="progressbar" accessibilityLabel="Đang tải lịch sử">
          <SkeletonBox height={52} radius={RADIUS.lg} />
          <SkeletonBox height={76} radius={RADIUS.lg} />
          <SkeletonBox height={76} radius={RADIUS.lg} />
        </View>
      ) : error ? (
        <>
          <Text style={[styles.caption, { color: theme.muted }]} accessibilityLiveRegion="polite">{error}</Text>
          <TouchableOpacity style={styles.inlineButton} onPress={onRetry} accessibilityRole="button">
            <Text style={[styles.link, { color: theme.primary }]}>Thử lại</Text>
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
          {filtered.map(({ receipt, summary }) => (
            <TouchableOpacity
              key={receipt.code}
              style={[styles.listItem, { borderColor: theme.border }]}
              onPress={() => selectRecord(receipt.code)}
              accessibilityRole="button"
              accessibilityLabel={`Xem phiếu ${receipt.code} của ${receipt.primaryValue}`}
            >
              <View style={styles.itemContent}>
                <View style={styles.recordHeader}>
                  <Text style={[styles.customer, { color: theme.ink }]}>{receipt.primaryValue}</Text>
                  {receipt.badgeText && <Text style={[styles.badge, { color: theme.primaryDark, backgroundColor: theme.soft }]} maxFontSizeMultiplier={MOTION.maxFontScale}>{receipt.badgeText}</Text>}
                </View>
                <Text style={[styles.caption, { color: theme.muted }]}>{summary}</Text>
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
    borderRadius: AUTOMOTIVE.panelRadius,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.card,
  },
  title: { ...TYPOGRAPHY.h2, color: AUTOMOTIVE.midnight },
  inlineButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 44, gap: SPACING.xs },
  link: { color: COLORS.peacock, fontFamily: FONTS.bold },
  search: {
    backgroundColor: AUTOMOTIVE.canvas, color: COLORS.text, minHeight: 48,
    paddingHorizontal: SPACING.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: AUTOMOTIVE.border,
  },
  listItem: {
    borderColor: AUTOMOTIVE.border, borderWidth: 1, borderRadius: RADIUS.lg,
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, padding: SPACING.md,
  },
  itemContent: { flex: 1, gap: SPACING.xs },
  recordHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: SPACING.sm, rowGap: SPACING.xs },
  code: { flexShrink: 1, color: COLORS.text, fontFamily: FONTS.bold, fontSize: 14 },
  listCode: { color: COLORS.muted, fontFamily: FONTS.medium, fontSize: 12, lineHeight: 18 },
  badge: {
    color: COLORS.peacockDark, backgroundColor: COLORS.seaGlassSoft,
    paddingHorizontal: SPACING.sm, paddingVertical: SPACING.xs, borderRadius: RADIUS.pill,
    fontSize: 12, fontFamily: FONTS.bold,
  },
  customer: { flexShrink: 1, color: COLORS.navy, fontFamily: FONTS.bold, fontSize: 16 },
  caption: { color: COLORS.muted, fontFamily: FONTS.medium, fontSize: 13, lineHeight: 19 },
  detailRow: { paddingTop: SPACING.md, gap: SPACING.xs, borderTopColor: COLORS.line, borderTopWidth: 1 },
  detailLabel: { color: COLORS.muted, fontFamily: FONTS.medium, fontSize: 13 },
  detailValue: { color: COLORS.text, fontSize: 15, fontFamily: FONTS.semibold, },
  highlight: { color: COLORS.brand700, fontFamily: FONTS.bold },
});
