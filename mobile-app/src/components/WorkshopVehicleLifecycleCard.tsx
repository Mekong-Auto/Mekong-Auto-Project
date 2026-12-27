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

type EventVisual = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
  bg: string;
};

const DEFAULT_PREVIEW_COUNT = 4;

function visualForEventType(eventType: string | null | undefined, COLORS: ThemedColors): EventVisual {
  const key = (eventType ?? '').trim().toUpperCase();
  switch (key) {
    case 'RECALL_CAMPAIGN':
      return { icon: 'warning-outline', color: COLORS.error, bg: COLORS.errorSoft };
    case 'JOB_CARD':
      return { icon: 'construct-outline', color: COLORS.peacockDark, bg: COLORS.seaGlassSoft };
    case 'WARRANTY_CLAIM':
      return { icon: 'shield-checkmark-outline', color: COLORS.successStrong, bg: COLORS.successSoft };
    case 'WARRANTY_RETURNED_PART':
      return { icon: 'cube-outline', color: COLORS.accentDark, bg: COLORS.accentSoft };
    case 'APPOINTMENT':
      return { icon: 'calendar-outline', color: COLORS.peacockDark, bg: COLORS.seaGlassSoft };
    case 'PRE_DELIVERY_ACCESSORY':
      return { icon: 'sparkles-outline', color: COLORS.accentDark, bg: COLORS.accentSoft };
    case 'SALES_DELIVERY_SYNC':
      return { icon: 'car-sport-outline', color: COLORS.success, bg: COLORS.successSoft };
    case 'OWNERSHIP_TRANSFER':
      return { icon: 'swap-horizontal-outline', color: COLORS.warning, bg: COLORS.warningSoft };
    default:
      return { icon: 'ellipse-outline', color: COLORS.muted, bg: COLORS.mist2 };
  }
}

function statusPillTone(status: string | null | undefined, COLORS: ThemedColors): { bg: string; text: string } {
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
    key === 'RETURNED'
  ) {
    return { bg: COLORS.successSoft, text: COLORS.successStrong };
  }
  if (key === 'CANCELLED' || key === 'REJECTED' || key === 'CUSTOMER_DECLINED' || key === 'NO_SHOW') {
    return { bg: COLORS.errorSoft, text: COLORS.error };
  }
  if (
    key === 'NOT_STARTED' ||
    key === 'OPEN' ||
    key === 'PENDING' ||
    key === 'PENDING_RETURN' ||
    key === 'SHORTAGE_DELAYED' ||
    key === 'REVISION_REQUESTED' ||
    key === 'QUOTED' ||
    key === 'WAITING_PARTS' ||
    key === 'QC_PENDING' ||
    key === 'PAYMENT_PENDING'
  ) {
    return { bg: COLORS.warningSoft, text: COLORS.warning };
  }
  return { bg: COLORS.seaGlassSoft, text: COLORS.peacockDark };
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
        <View style={styles.headerTitleWrap}>
          <View style={styles.headerIcon}>
            <Ionicons name="time-outline" size={16} color={COLORS.peacockDark} accessible={false} />
          </View>
          <View style={styles.headerTextCol}>
            <View style={styles.headerTitleLine}>
              <Text style={styles.title} maxFontSizeMultiplier={MOTION.maxFontScale}>
                Hồ sơ vòng đời xe 360°
              </Text>
              {events.length > 0 && (
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                    {lifecycle?.totalEvents ?? events.length}
                  </Text>
                </View>
              )}
            </View>
            {deliveredText ? (
              <Text style={styles.subtitle} maxFontSizeMultiplier={MOTION.maxFontScale}>
                Bàn giao xe mới: {deliveredText}
              </Text>
            ) : (
              <Text style={styles.subtitle} maxFontSizeMultiplier={MOTION.maxFontScale}>
                Tổng hợp bàn giao, phụ kiện, lịch hẹn, sửa chữa & triệu hồi
              </Text>
            )}
          </View>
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
              const visual = visualForEventType(event.eventType, COLORS);
              const statusText = lifecycleEventStatusLabel(event.eventType, event.status);
              const statusTone = statusPillTone(event.status, COLORS);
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
                    <View style={[styles.nodeCircle, { backgroundColor: visual.bg, borderColor: visual.color }]}>
                      <Ionicons name={visual.icon} size={14} color={visual.color} accessible={false} />
                    </View>
                    {!isLast && <View style={styles.railLine} />}
                  </View>

                  <View style={[styles.eventContent, !isLast && styles.eventContentSpaced]}>
                    <View style={styles.eventMetaTop}>
                      <Text
                        style={[styles.eventCategory, { color: visual.color }]}
                        maxFontSizeMultiplier={MOTION.maxFontScale}
                        numberOfLines={1}
                      >
                        {lifecycleEventTypeLabel(event.eventType)}
                      </Text>
                      {!!statusText && (
                        <View style={[styles.statusBadge, { backgroundColor: statusTone.bg }]}>
                          <Text
                            style={[styles.statusBadgeText, { color: statusTone.text }]}
                            maxFontSizeMultiplier={MOTION.maxFontScale}
                            numberOfLines={1}
                          >
                            {statusText}
                          </Text>
                        </View>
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
                      <View style={styles.chipWrap}>
                        {chips.map((chip) => (
                          <View key={chip} style={styles.detailChip}>
                            <Text
                              style={styles.detailChipText}
                              maxFontSizeMultiplier={MOTION.maxFontScale}
                              numberOfLines={1}
                            >
                              {chip}
                            </Text>
                          </View>
                        ))}
                      </View>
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
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.surfaceGlassBorder,
    padding: SPACING.md,
    marginTop: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  headerIcon: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.seaGlassSoft,
    borderWidth: 1,
    borderColor: COLORS.seaGlassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {
    flex: 1,
  },
  headerTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.ink,
  },
  countBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.seaGlassSoft,
    borderWidth: 1,
    borderColor: COLORS.seaGlassBorder,
  },
  countBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.peacockDark,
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
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
  },
  errorText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: COLORS.warning,
    lineHeight: 18,
  },
  filterScroll: {
    marginBottom: SPACING.sm,
    marginHorizontal: -2,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  filterChip: {
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: COLORS.peacock,
    borderColor: COLORS.peacock,
  },
  filterChipText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.ink3,
  },
  filterChipTextActive: {
    color: COLORS.white,
  },
  timelineList: {
    marginTop: 4,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  railCol: {
    width: 30,
    alignItems: 'center',
    marginRight: 10,
  },
  nodeCircle: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  railLine: {
    flex: 1,
    width: 2,
    backgroundColor: COLORS.line,
    marginVertical: 4,
    borderRadius: 1,
  },
  eventContent: {
    flex: 1,
    paddingBottom: 4,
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
    marginBottom: 4,
  },
  eventCategory: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    flexShrink: 1,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    maxWidth: '58%',
  },
  statusBadgeText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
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
  },
  eventSummary: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.ink3,
    lineHeight: 18,
    marginTop: 4,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  detailChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  detailChipText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.ink3,
  },
  expandBtn: {
    marginTop: SPACING.sm,
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.seaGlassBorder,
    backgroundColor: COLORS.seaGlassSoft,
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
