import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { AUTOMOTIVE, COLORS, FONTS, RADIUS, SHADOWS, SPACING, STAFF_CONTENT } from '../theme/tokens';
import { parseWorkshopTaskPage } from '../utils/workshopDisplay';

type Props = {
  currentPage: number;
  pageCount: number;
  onChangePage: (page: number) => void;
};

export function WorkshopTaskPager({ currentPage, pageCount, onChangePage }: Props) {
  const [jumpOpen, setJumpOpen] = useState(false);
  const [pageInput, setPageInput] = useState('');
  const [invalidInput, setInvalidInput] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const lastPage = pageCount - 1;
  const pageButtons = [
    { label: 'Trang đầu', icon: 'play-skip-back-outline', target: 0 },
    { label: 'Trang trước', icon: 'chevron-back', target: Math.max(0, currentPage - 1) },
    { label: 'Trang sau', icon: 'chevron-forward', target: Math.min(lastPage, currentPage + 1) },
    { label: 'Trang cuối', icon: 'play-skip-forward-outline', target: lastPage },
  ] as const;

  function openJump() {
    setPageInput(String(currentPage + 1));
    setInvalidInput(false);
    setJumpOpen(true);
  }

  function closeJump() {
    Keyboard.dismiss();
    setJumpOpen(false);
  }

  function submitJump() {
    const page = parseWorkshopTaskPage(pageInput, pageCount);
    if (page === undefined) {
      setInvalidInput(true);
      return;
    }
    closeJump();
    onChangePage(page);
  }

  function pageButton({ label, icon, target }: (typeof pageButtons)[number]) {
    const disabled = target === currentPage;
    return (
      <Pressable key={label} style={styles.navButton} accessibilityRole="button" accessibilityLabel={label}
        accessibilityState={{ disabled }} disabled={disabled} onPress={() => onChangePage(target)}>
        <Ionicons name={icon} size={20} color={disabled ? COLORS.placeholder : COLORS.brand700} />
      </Pressable>
    );
  }

  return (
    <View style={styles.pager}>
      {pageButtons.slice(0, 2).map(pageButton)}
      <Pressable style={styles.pageButton} accessibilityRole="button"
        accessibilityLabel={`Trang ${currentPage + 1} trên ${pageCount}, chọn trang`} onPress={openJump}>
        <Text style={styles.pageLabel} accessibilityLiveRegion="polite">{currentPage + 1} / {pageCount}</Text>
        <Ionicons name="create-outline" size={16} color={COLORS.brand700} />
      </Pressable>
      {pageButtons.slice(2).map(pageButton)}

      {jumpOpen && (
        <Modal transparent animationType="fade" onRequestClose={closeJump} onShow={() => input.current?.focus()}>
          <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.dialog} accessibilityViewIsModal>
              <Text style={styles.heading} accessibilityRole="header">Chuyển đến trang</Text>
              <Text style={styles.hint}>Nhập số từ 1 đến {pageCount}.</Text>
              <TextInput ref={input} style={styles.input} accessibilityLabel="Số trang"
                value={pageInput} onChangeText={(value) => { setPageInput(value); setInvalidInput(false); }}
                inputMode="numeric" selectTextOnFocus returnKeyType="go" onSubmitEditing={submitJump} />
              {invalidInput && (
                <Text style={styles.error} accessibilityRole="alert">Số trang phải là số nguyên từ 1 đến {pageCount}.</Text>
              )}
              <View style={styles.actions}>
                <Pressable style={styles.navButton} accessibilityRole="button" onPress={closeJump}>
                  <Text style={styles.pageLabel}>Hủy</Text>
                </Pressable>
                <Pressable style={[styles.navButton, styles.submit]} accessibilityRole="button" onPress={submitJump}>
                  <Text style={styles.submitLabel}>Đến trang</Text>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pager: {
    ...STAFF_CONTENT, flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: SPACING.sm, paddingVertical: SPACING.xs,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: AUTOMOTIVE.border, backgroundColor: AUTOMOTIVE.canvas,
  },
  navButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pageButton: {
    minHeight: 44, flexShrink: 1, flexDirection: 'row', gap: SPACING.xs, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: SPACING.sm, borderRadius: RADIUS.md, backgroundColor: COLORS.brandBlueSoft,
  },
  pageLabel: { fontFamily: FONTS.bold, color: COLORS.brand700, textAlign: 'center' },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.backdrop, padding: SPACING.lg },
  dialog: { width: '100%', maxWidth: 360, padding: SPACING.lg, gap: SPACING.sm,
    borderRadius: RADIUS.card, backgroundColor: COLORS.white, ...SHADOWS.modal },
  heading: { fontFamily: FONTS.bold, color: COLORS.ink, fontSize: 20 },
  hint: { fontFamily: FONTS.medium, color: COLORS.muted },
  input: { minHeight: 48, borderWidth: 1, borderColor: AUTOMOTIVE.border, borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md, fontSize: 17, color: COLORS.ink },
  error: { fontFamily: FONTS.medium, color: COLORS.error },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: SPACING.sm },
  submit: { backgroundColor: COLORS.brand700, paddingHorizontal: SPACING.md, borderRadius: RADIUS.md },
  submitLabel: { fontFamily: FONTS.bold, color: COLORS.white },
});
