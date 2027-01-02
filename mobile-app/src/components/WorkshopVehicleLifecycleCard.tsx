// src/components/WorkshopVehicleLifecycleCard.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  isWorkshopId,
  type WorkshopVehicleLifecycle,
  type WorkshopVehicleLifecycleEvent,
} from '../services/workshopIntakeService';
import { FONTS, MOTION, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import { useThemedColors, useThemedStyles, type ThemedColors } from '../theme/RoleThemeContext';
import { hapticSelection } from '../utils/haptics';
import {
  lifecycleEventDisplayTitle,
  lifecycleEventHighlights,
  lifecycleEventShortLabel,
  lifecycleEventStatusLabel,
  lifecycleEventTypeLabel,
} from '../utils/workshopDisplay';

const DEFAULT_PREVIEW_COUNT = 4;

function eventToneColor(eventType: string | null | undefined, COLORS: ThemedColors): string {
  const key = (eventType ?? '').trim().toUpperCase();
  switch (key) {
    case 'RECALL_CAMPAIGN':
      return COLORS.error;
    case 'JOB_CARD':
    case 'APPOINTMENT':
      return COLORS.peacockDark;
    case 'WARRANTY_CLAIM':
      return COLORS.successStrong;
    case 'WARRANTY_RETURNED_PART':
    case 'PRE_DELIVERY_ACCESSORY':
      return COLORS.accentDark;
    case 'SALES_DELIVERY_SYNC':
      return COLORS.success;
    case 'OWNERSHIP_TRANSFER':
      return COLORS.warning;
    default:
      return COLORS.muted;
  }
}

function statusToneColor(status: string | null | undefined, COLORS: ThemedColors): string {
  const key = (status ?? '').trim().toUpperCase();
  if (
    key === 'COMPLETED' ||
    key === 'CLOSED' ||
    key === 'QC_PASSED' ||
    key === 'INSPECTION_COMPLETED' ||
    key === 'DELIVERED' ||
    key === 'SYNCED' ||
    key === 'APPLIED' ||
    key === 'RESOLVED' ||
    key === 'APPROVED' ||
    key === 'PAID' ||
    key === 'RETURNED' ||
    key === 'RECEIVED_AT_WAREHOUSE' ||
    key === 'SHIPPED_TO_OEM'
  ) {
    return COLORS.successStrong;
  }
  if (
    key === 'CANCELLED' ||
    key === 'REJECTED' ||
    key === 'CUSTOMER_DECLINED' ||
    key === 'NO_SHOW' ||
    key === 'SCRAPPED'
  ) {
    return COLORS.error;
  }
  if (
    key === 'NOT_STARTED' ||
    key === 'OPEN' ||
    key === 'PENDING' ||
    key === 'PENDING_APPROVAL' ||
    key === 'PENDING_RETURN' ||
    key === 'INVITED' ||
    key === 'SHORTAGE_DELAYED' ||
    key === 'REVISION_REQUESTED' ||
    key === 'QUOTED' ||
    key === 'WAITING_PARTS' ||
    key === 'QC_PENDING' ||
    key === 'PAYMENT_PENDING'
  ) {
    return COLORS.warning;
  }
  return COLORS.peacockDark;
}

function formatOccurredAtVi(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const hh = String(parsed.getHours()).padStart(2, '0');
  const mm = String(parsed.getMinutes()).padStart(2, '0');
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mo = String(parsed.getMonth() + 1).padStart(2, '0');
  const yy = parsed.getFullYear();
  return `${hh}:${mm} · ${dd}/${mo}/${yy}`;
}

function formatDeliveredDateVi(value?: string | null): string | null {
  if (!value) return null;
  const datePart = value.split('T')[0] ?? value;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart.trim());
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return value;
}

export interface WorkshopVehicleLifecycleCardProps {
  lifecycle: WorkshopVehicleLifecycle | null;
  error?: boolean;
  canOpenJobCard?: boolean;
  openingCardId?: string | null;
  disabled?: boolean;
  onOpenJobCard?: (jobCardId: string) => void;
}

export function WorkshopVehicleLifecycleCard({
  lifecycle,
  error = false,
  canOpenJobCard = false,
  openingCardId = null,
  disabled = false,
  onOpenJobCard,
}: WorkshopVehicleLifecycleCardProps) {
  const COLORS = useThemedColors();
  const styles = useThemedStyles(createStyles);
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [expanded, setExpanded] = useState(false);

  const events = useMemo(() => lifecycle?.events ?? [], [lifecycle?.events]);

  const filterChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of events) {
      const key = (ev.eventType ?? 'OTHER').trim().toUpperCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()].map(([typeKey, count]) => ({
      key: typeKey,
      label: lifecycleEventShortLabel(typeKey),
      count,
    }));
  }, [events]);

  const activeFilter =
    selectedType === 'ALL' || filterChips.some((chip) => chip.key === selectedType)
      ? selectedType
      : 'ALL';

  const filteredEvents = useMemo(() => {
    if (activeFilter === 'ALL') return events;
    return events.filter((ev) => (ev.eventType ?? 'OTHER').trim().toUpperCase() === activeFilter);
  }, [activeFilter, events]);

  if (!error && events.length === 0) {
    return null;
  }

  const deliveredText = formatDeliveredDateVi(lifecycle?.deliveredAt);
  const visibleEvents = expanded
    ? filteredEvents
    : filteredEvents.slice(0, DEFAULT_PREVIEW_COUNT);
  const remainingCount = Math.max(0, filteredEvents.length - visibleEvents.length);

  return (
    <View style={[styles.card, SHADOWS.card]}>
      <View style={styles.headerRow}>
        <View style={styles.headerTextCol}>
          <View style={styles.headerTitleLine}>
            <Text style={styles.title} maxFontSizeMultiplier={MOTION.maxFontScale}>
              Hồ sơ vòng đời xe 360°
            </Text>
            {events.length > 0 && (
              <Text style={styles.countMetaText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                {lifecycle?.totalEvents ?? events.length} sự kiện
              </Text>
            )}
          </View>
          {deliveredText && (
            <Text style={styles.subtitle} maxFontSizeMultiplier={MOTION.maxFontScale}>
              Bàn giao xe mới: {deliveredText}
            </Text>
          )}
        </View>
      </View>

      {error && events.length === 0 ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={COLORS.warning} accessible={false} />
          <Text style={styles.errorText}>
            Chưa tải được dòng thời gian vòng đời xe 360° từ Workshop. Kéo xuống để thử lại.
          </Text>
        </View>
      ) : (
        <>
          {filterChips.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
              style={styles.filterScroll}
            >
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected: activeFilter === 'ALL' }}
                style={[styles.filterChip, activeFilter === 'ALL' && styles.filterChipActive]}
                onPress={() => {
                  hapticSelection();
                  setSelectedType('ALL');
                  setExpanded(false);
                }}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    activeFilter === 'ALL' && styles.filterChipTextActive,
                  ]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  Tất cả ({events.length})
                </Text>
              </TouchableOpacity>

              {filterChips.map((chip) => {
                const isSelected = activeFilter === chip.key;
                return (
                  <TouchableOpacity
                    key={chip.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    style={[styles.filterChip, isSelected && styles.filterChipActive]}
                    onPress={() => {
                      hapticSelection();
                      setSelectedType(chip.key);
                      setExpanded(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        isSelected && styles.filterChipTextActive,
                      ]}
                      maxFontSizeMultiplier={MOTION.maxFontScale}
                    >
                      {chip.label} ({chip.count})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          <View style={styles.timelineList}>
            {visibleEvents.map((event: WorkshopVehicleLifecycleEvent, index: number) => {
              const eventColor = eventToneColor(event.eventType, COLORS);
              const statusText = lifecycleEventStatusLabel(event.eventType, event.status);
              const statusColor = statusToneColor(event.status, COLORS);
              const occurredText = formatOccurredAtVi(event.occurredAt);
              const displayTitle = lifecycleEventDisplayTitle(event);
              const { summary, chips } = lifecycleEventHighlights(event);
              const isLast = index === visibleEvents.length - 1;
              const openableJobCardId =
                canOpenJobCard &&
                onOpenJobCard &&
                (event.eventType ?? '').trim().toUpperCase() === 'JOB_CARD' &&
                event.referenceId &&
                isWorkshopId(event.referenceId)
                  ? event.referenceId
                  : null;
              const isOpeningThis = Boolean(openableJobCardId && openingCardId === openableJobCardId);
              const rowKey = `${event.eventType}-${event.referenceId ?? event.referenceCode ?? index}-${event.occurredAt ?? index}`;

              const rowBody = (
                <View style={styles.timelineRow}>
                  <View style={styles.railCol}>
                    <View style={[styles.nodeDot, { backgroundColor: eventColor }]} />
                    {!isLast && <View style={styles.railLine} />}
                  </View>

                  <View style={[styles.eventContent, !isLast && styles.eventContentSpaced]}>
                    <View style={styles.eventMetaTop}>
                      <Text
                        style={[styles.eventCategory, { color: eventColor }]}
                        maxFontSizeMultiplier={MOTION.maxFontScale}
                        numberOfLines={1}
                      >
                        {lifecycleEventTypeLabel(event.eventType)}
                      </Text>
                      {!!statusText && (
                        <Text
                          style={[styles.statusInlineText, { color: statusColor }]}
                          maxFontSizeMultiplier={MOTION.maxFontScale}
                          numberOfLines={1}
                        >
                          {statusText}
                        </Text>
                      )}
                    </View>

                    <View style={styles.eventTitleRow}>
                      <Text style={styles.eventTitle} numberOfLines={2}>
                        {displayTitle}
                      </Text>
                      {openableJobCardId && (
                        isOpeningThis ? (
                          <ActivityIndicator size="small" color={COLORS.peacockDark} />
                        ) : (
                          <Ionicons name="chevron-forward" size={16} color={COLORS.muted} accessible={false} />
                        )
                      )}
                    </View>

                    {!!occurredText && (
                      <Text style={styles.eventTime} maxFontSizeMultiplier={MOTION.maxFontScale}>
                        {occurredText}
                      </Text>
                    )}

                    {!!summary && (
                      <Text style={styles.eventSummary} numberOfLines={3}>
                        {summary}
                      </Text>
                    )}

                    {chips.length > 0 && (
                      <Text
                        style={styles.detailMetaLine}
                        maxFontSizeMultiplier={MOTION.maxFontScale}
                      >
                        {chips.join(' · ')}
                      </Text>
                    )}
                  </View>
                </View>
              );

              if (openableJobCardId) {
                return (
                  <TouchableOpacity
                    key={rowKey}
                    accessibilityRole="button"
                    accessibilityLabel={`Mở chi tiết ${displayTitle}`}
                    disabled={disabled || openingCardId !== null}
                    activeOpacity={0.74}
                    onPress={() => {
                      hapticSelection();
                      onOpenJobCard?.(openableJobCardId);
                    }}
                  >
                    {rowBody}
                  </TouchableOpacity>
                );
              }

              return <View key={rowKey}>{rowBody}</View>;
            })}
          </View>

          {filteredEvents.length > DEFAULT_PREVIEW_COUNT && (
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.expandBtn}
              onPress={() => {
                hapticSelection();
                setExpanded((prev) => !prev);
              }}
            >
              <Text style={styles.expandBtnText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                {expanded ? 'Thu gọn vòng đời xe' : `Xem thêm ${remainingCount} sự kiện`}
              </Text>
              <Ionicons
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={15}
                color={COLORS.peacockDark}
                accessible={false}
              />
            </TouchableOpacity>
          )}
        </>
      )}
    </View>
  );
}

const createStyles = (COLORS: ThemedColors) => StyleSheet.create({
  card: {
    backgroundColor: COLORS.surfaceGlass,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.surfaceGlassBorder,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
    marginTop: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  headerTextCol: {
    flex: 1,
  },
  headerTitleLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontFamily: FONTS.extraBold,
    fontSize: 15.5,
    color: COLORS.ink,
    flexShrink: 1,
  },
  countMetaText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    color: COLORS.muted,
    flexShrink: 0,
  },
  subtitle: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.warningSoft,
    borderRadius: RADIUS.sm,
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  errorText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: COLORS.warning,
    lineHeight: 18,
  },
  filterScroll: {
    marginBottom: SPACING.md,
    marginHorizontal: -2,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  filterChip: {
    minHeight: MOTION.touchMinSize,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.mist2,
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: COLORS.peacock,
  },
  filterChipText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.ink3,
  },
  filterChipTextActive: {
    color: COLORS.white,
    fontFamily: FONTS.bold,
  },
  timelineList: {
    marginTop: 2,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  railCol: {
    width: 18,
    alignItems: 'center',
    marginRight: 10,
  },
  nodeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 4,
  },
  railLine: {
    flex: 1,
    width: 1.5,
    backgroundColor: COLORS.line,
    marginTop: 5,
    marginBottom: 4,
    borderRadius: 1,
  },
  eventContent: {
    flex: 1,
    paddingBottom: 8,
  },
  eventContentSpaced: {
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.line,
    marginBottom: 12,
  },
  eventMetaTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 3,
  },
  eventCategory: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    flexShrink: 1,
  },
  statusInlineText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    flexShrink: 0,
    maxWidth: '58%',
  },
  eventTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  eventTitle: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.ink,
    lineHeight: 20,
  },
  eventTime: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  eventSummary: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.ink3,
    lineHeight: 18,
    marginTop: 4,
  },
  detailMetaLine: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.muted,
    fontVariant: ['tabular-nums'],
    marginTop: 5,
  },
  expandBtn: {
    marginTop: SPACING.xs,
    minHeight: MOTION.touchMinSize,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
  },
  expandBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.peacockDark,
  },
});
