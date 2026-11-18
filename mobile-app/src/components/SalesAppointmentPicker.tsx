import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import {
  formatSalesCalendarDay,
  parseSalesAppointment,
  salesCalendarDays,
  salesCalendarSelection,
  salesCalendarToday,
} from '../utils/salesAppointment';

type Props = { value: string; onApply: (value: string) => void; onClose: () => void };
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const monthStart = (day: Date, offset = 0) => new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + offset, 1));

export function SalesAppointmentPicker({ value, onApply, onClose }: Props) {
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
      onApply(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ngày giờ lái thử không hợp lệ.');
    }
  };

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.card} accessibilityViewIsModal>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={styles.title} accessibilityRole="header">Chọn ngày giờ lái thử</Text>
            <View style={styles.monthBar}>
              <TouchableOpacity
                style={[styles.navButton, !canGoBack && styles.disabled]}
                disabled={!canGoBack}
                onPress={() => setMonth((current) => monthStart(current, -1))}
                accessibilityRole="button"
                accessibilityLabel="Tháng trước"
              >
                <Ionicons name="chevron-back" size={20} color={COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.month} accessibilityLiveRegion="polite">Tháng {monthIndex + 1}, {year}</Text>
              <TouchableOpacity
                style={styles.navButton}
                onPress={() => setMonth((current) => monthStart(current, 1))}
                accessibilityRole="button"
                accessibilityLabel="Tháng sau"
              >
                <Ionicons name="chevron-forward" size={20} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.grid}>
              {WEEKDAYS.map((label) => (
                <Text key={label} style={styles.weekday}>{label}</Text>
              ))}
              {salesCalendarDays(year, monthIndex).map((number, index) => {
                if (number === null) return <View key={`empty-${index}`} style={styles.day} />;
                const date = new Date(Date.UTC(year, monthIndex, number));
                const past = date.getTime() < today.getTime();
                const selected = date.getTime() === day.getTime();
                return (
                  <TouchableOpacity
                    key={number}
                    style={[styles.day, selected && styles.selected]}
                    disabled={past}
                    onPress={() => { setDay(date); setError(''); }}
                    accessibilityRole="button"
                    accessibilityLabel={formatSalesCalendarDay(date)}
                    accessibilityState={{ selected, disabled: past }}
                  >
                    <Text style={[styles.dayText, past && styles.disabled, selected && styles.selectedText]}>{number}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.timeRow}>
              <View style={styles.timeLabel}>
                <Text style={styles.caption}>Giờ lái thử</Text>
                <Text style={styles.hint}>{formatSalesCalendarDay(day)} · Giờ Việt Nam</Text>
              </View>
              <TextInput
                style={styles.timeInput}
                accessibilityLabel="Giờ lái thử"
                value={time}
                onChangeText={changeTime}
                inputMode="numeric"
                placeholder="HH:mm"
                placeholderTextColor={COLORS.placeholder}
                maxLength={5}
              />
            </View>
            <Text style={styles.hint}>Showroom nhận lịch từ 08:00 đến trước 18:00.</Text>
            {!!error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
            <View style={styles.actions}>
              <TouchableOpacity style={[styles.action, styles.cancel]} onPress={onClose} accessibilityRole="button">
                <Text style={styles.caption}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.action, styles.apply]} onPress={apply} accessibilityRole="button">
                <Text style={[styles.caption, styles.selectedText]}>Áp dụng</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.backdrop, padding: SPACING.lg },
  card: {
    width: '100%', maxWidth: 420, maxHeight: '92%', backgroundColor: COLORS.white,
    borderRadius: RADIUS.card, ...SHADOWS.modal,
  },
  content: { padding: SPACING.lg, gap: SPACING.sm },
  title: { color: COLORS.text, fontSize: 19, fontFamily: FONTS.bold, fontWeight: '700' },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { color: COLORS.text, fontSize: 15, fontFamily: FONTS.semibold, fontWeight: '600' },
  navButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.42 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: '14.2857%', textAlign: 'center', color: COLORS.muted, fontSize: 12, paddingBottom: SPACING.xs },
  day: { width: '14.2857%', minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.pill },
  dayText: { color: COLORS.text, fontSize: 15 },
  selected: { backgroundColor: COLORS.brand600 },
  selectedText: { color: COLORS.white, fontWeight: '700' },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm, marginTop: SPACING.xs },
  timeLabel: { flex: 1, gap: SPACING.xs },
  caption: { color: COLORS.text, fontFamily: FONTS.semibold, fontWeight: '600', fontSize: 14 },
  hint: { color: COLORS.muted, fontSize: 12 },
  timeInput: {
    backgroundColor: COLORS.mist, color: COLORS.text, borderWidth: 1, borderColor: COLORS.line,
    borderRadius: RADIUS.lg, minHeight: 44, width: 86, textAlign: 'center', fontSize: 16,
  },
  error: { color: COLORS.error, fontSize: 13 },
  actions: { flexDirection: 'row', gap: SPACING.sm },
  action: { flex: 1, minHeight: 44, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  cancel: { backgroundColor: COLORS.mist },
  apply: { backgroundColor: COLORS.ink },
});
