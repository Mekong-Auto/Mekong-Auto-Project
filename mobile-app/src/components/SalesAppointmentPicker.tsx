import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { Easing, FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { COLORS, FONTS, HIT_SLOP, MOTION, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { hapticSelection } from '../utils/haptics';
import {
  formatSalesCalendarDay,
  parseSalesAppointment,
  salesCalendarDays,
  salesCalendarSelection,
  salesCalendarToday,
} from '../utils/salesAppointment';

type Props = { value: string; onApply: (value: string) => void; onClose: () => void; inline?: boolean };
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const monthStart = (day: Date, offset = 0) => new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + offset, 1));

export function SalesAppointmentPicker({ value, onApply, onClose, inline = false }: Props) {
  const theme = useRoleTheme();
  const reducedMotion = useReducedMotion();
  const [initial] = useState(() => salesCalendarSelection(value));
  const [today] = useState(salesCalendarToday);
  const [month, setMonth] = useState(() => monthStart(initial.day));
  const [day, setDay] = useState(initial.day);
  const [time, setTime] = useState(initial.time);
  const [error, setError] = useState('');
  const year = month.getUTCFullYear();
  const monthIndex = month.getUTCMonth();
  const canGoBack = month.getTime() > monthStart(today).getTime();

  const changeTime = (input: string) => {
    const digits = input.replace(/\D/g, '').slice(0, 4);
    setTime(digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits);
    setError('');
  };

  const apply = () => {
    const next = `${formatSalesCalendarDay(day)} - ${time}`;
    try {
      parseSalesAppointment(next);
      hapticSelection();
      onApply(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ngày giờ lái thử không hợp lệ.');
    }
  };

  const content = (
    <KeyboardAvoidingView style={[styles.backdrop, { backgroundColor: theme.backdrop }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Đóng lịch lái thử" />
      <Animated.View
        entering={reducedMotion ? undefined : FadeInDown.duration(220).easing(Easing.out(Easing.cubic))}
        style={[styles.card, { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }]}
        accessibilityViewIsModal
      >
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.headerRow}>
              <Text style={[styles.title, { color: theme.ink }]} accessibilityRole="header">Chọn ngày giờ lái thử</Text>
              <TouchableOpacity
                style={[styles.closeBtn, { backgroundColor: theme.mist }]}
                onPress={onClose}
                hitSlop={HIT_SLOP}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
              >
                <Ionicons name="close" size={19} color={theme.muted} />
              </TouchableOpacity>
            </View>

            <View style={styles.monthBar}>
              <TouchableOpacity
                style={[styles.navButton, { backgroundColor: theme.mist }, !canGoBack && styles.disabled]}
                disabled={!canGoBack}
                onPress={() => {
                  hapticSelection();
                  setMonth((current) => monthStart(current, -1));
                }}
                accessibilityRole="button"
                accessibilityLabel="Tháng trước"
              >
                <Ionicons name="chevron-back" size={20} color={theme.ink} />
              </TouchableOpacity>
              <Text style={[styles.month, { color: theme.ink }]} accessibilityLiveRegion="polite">Tháng {monthIndex + 1}, {year}</Text>
              <TouchableOpacity
                style={[styles.navButton, { backgroundColor: theme.mist }]}
                onPress={() => {
                  hapticSelection();
                  setMonth((current) => monthStart(current, 1));
                }}
                accessibilityRole="button"
                accessibilityLabel="Tháng sau"
              >
                <Ionicons name="chevron-forward" size={20} color={theme.ink} />
              </TouchableOpacity>
            </View>

            <View style={styles.grid}>
              {WEEKDAYS.map((label) => (
                <Text key={label} style={[styles.weekday, { color: theme.muted }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
                  {label}
                </Text>
              ))}
              {salesCalendarDays(year, monthIndex).map((number, index) => {
                if (number === null) return <View key={`empty-${index}`} style={styles.day} />;
                const date = new Date(Date.UTC(year, monthIndex, number));
                const past = date.getTime() < today.getTime();
                const selected = date.getTime() === day.getTime();
                return (
                  <TouchableOpacity
                    key={number}
                    style={styles.day}
                    disabled={past}
                    onPress={() => {
                      hapticSelection();
                      setDay(date);
                      setError('');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={formatSalesCalendarDay(date)}
                    accessibilityState={{ selected, disabled: past }}
                  >
                    {selected ? (
                      <View style={[styles.selectedHalo, { backgroundColor: theme.softActive }]}>
                        <View style={[styles.selectedCircle, { backgroundColor: theme.primary }]}>
                          <Text style={styles.selectedText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                            {number}
                          </Text>
                        </View>
                      </View>
                    ) : (
                      <Text
                        style={[styles.dayText, { color: theme.ink }, past && styles.disabled]}
                        maxFontSizeMultiplier={MOTION.maxFontScale}
                      >
                        {number}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={[styles.timeRow, { borderTopColor: theme.line }]}>
              <View style={styles.timeLabel}>
                <Text style={[styles.caption, { color: theme.ink }]}>Giờ lái thử</Text>
                <Text style={[styles.hint, { color: theme.muted }]}>{formatSalesCalendarDay(day)} · Giờ Việt Nam</Text>
              </View>
              <TextInput
                style={[styles.timeInput, { backgroundColor: theme.mist, color: theme.ink, borderColor: theme.line }]}
                accessibilityLabel="Giờ lái thử"
                value={time}
                onChangeText={changeTime}
                keyboardType="number-pad"
                inputMode="numeric"
                placeholder="HH:mm"
                placeholderTextColor={theme.muted}
                maxLength={5}
              />
            </View>
            <Text style={[styles.hint, { color: theme.muted }]}>Showroom nhận lịch từ 08:00 đến trước 18:00.</Text>
            {!!error && <Text style={[styles.error, { color: theme.error }]} accessibilityLiveRegion="polite">{error}</Text>}
            <View style={styles.actions}>
              <TouchableOpacity style={[styles.action, styles.cancel, { backgroundColor: theme.mist, borderColor: theme.line }]} onPress={onClose} accessibilityRole="button">
                <Text style={[styles.cancelText, { color: theme.ink }]}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.action, styles.apply, { backgroundColor: theme.primary }]} onPress={apply} accessibilityRole="button">
                <Text style={styles.applyText}>Áp dụng</Text>
              </TouchableOpacity>
            </View>
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );

  if (inline) {
    return <View style={styles.inlineHost}>{content}</View>;
  }

  return (
    <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  inlineHost: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 40 },
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.backdrop, padding: SPACING.lg },
  card: {
    width: '100%', maxWidth: 420, maxHeight: '92%', backgroundColor: COLORS.white,
    borderRadius: RADIUS.modal, ...SHADOWS.modal,
  },
  content: { padding: SPACING.lg, gap: SPACING.sm },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  title: { color: COLORS.ink, fontSize: 19, fontFamily: FONTS.extraBold, flex: 1 },
  closeBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.mist,
    alignItems: 'center', justifyContent: 'center',
  },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  month: { color: COLORS.ink, fontSize: 15, fontFamily: FONTS.bold },
  navButton: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.mist,
  },
  disabled: { opacity: 0.36 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: {
    width: '14.2857%', textAlign: 'center', color: COLORS.muted,
    fontFamily: FONTS.bold, fontSize: 12, paddingBottom: SPACING.xs,
  },
  day: { width: '14.2857%', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  dayText: { color: COLORS.ink, fontFamily: FONTS.semibold, fontSize: 14.5 },
  selectedHalo: { borderRadius: RADIUS.pill, padding: 3, backgroundColor: 'rgba(119, 178, 189, 0.28)' },
  selectedCircle: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.peacock,
    alignItems: 'center', justifyContent: 'center',
  },
  selectedText: { color: COLORS.white, fontFamily: FONTS.bold, fontSize: 14 },
  timeRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: SPACING.sm, marginTop: SPACING.xs, paddingTop: SPACING.sm,
    borderTopWidth: 1, borderTopColor: COLORS.line,
  },
  timeLabel: { flex: 1, gap: 2 },
  caption: { color: COLORS.ink, fontFamily: FONTS.bold, fontSize: 14 },
  hint: { color: COLORS.muted, fontFamily: FONTS.medium, fontSize: 12, lineHeight: 17 },
  timeInput: {
    backgroundColor: COLORS.mist, color: COLORS.ink, borderWidth: 1, borderColor: COLORS.line,
    borderRadius: RADIUS.md, minHeight: 46, width: 92, textAlign: 'center',
    fontFamily: FONTS.bold, fontSize: 16, fontVariant: ['tabular-nums'],
  },
  error: { color: COLORS.error, fontFamily: FONTS.semibold, fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.xs },
  action: { flex: 1, minHeight: 48, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  cancel: { backgroundColor: COLORS.mist, borderWidth: 1, borderColor: COLORS.line },
  cancelText: { color: COLORS.ink, fontFamily: FONTS.bold, fontSize: 14 },
  apply: { backgroundColor: COLORS.peacock },
  applyText: { color: COLORS.white, fontFamily: FONTS.bold, fontSize: 14 },
});
