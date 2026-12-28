import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { AUTOMOTIVE, COLORS, FONTS, MOTION, RADIUS, SHADOWS, SPACING, STAFF_CONTENT } from '../theme/tokens';
import { hapticLight, hapticSelection } from '../utils/haptics';
import { parseWorkshopTaskPage } from '../utils/workshopDisplay';
import { useRoleTheme } from '../theme/RoleThemeContext';

export type PaginationToken = number | 'ellipsis-left' | 'ellipsis-right';

export function buildPaginationTokens(
  page: number,
  totalPages: number,
  compact = false,
): PaginationToken[] {
  const safeTotal = Math.max(1, Math.floor(totalPages));
  const safePage = Math.max(1, Math.min(safeTotal, Math.floor(page)));

  if (safeTotal <= 6) {
    return Array.from({ length: safeTotal }, (_, i) => i + 1);
  }

  if (compact) {
    if (safePage <= 3) {
      return [1, 2, 3, 'ellipsis-right', safeTotal];
    }
    if (safePage >= safeTotal - 2) {
      return [1, 'ellipsis-left', safeTotal - 2, safeTotal - 1, safeTotal];
    }
    return [1, 'ellipsis-left', safePage, 'ellipsis-right', safeTotal];
  }

  if (safePage <= 3) {
    return [1, 2, 3, 4, 'ellipsis-right', safeTotal];
  }
  if (safePage === 4) {
    return [1, 2, 3, 4, 5, 'ellipsis-right', safeTotal];
  }
  if (safePage >= safeTotal - 2) {
    return [1, 'ellipsis-left', safeTotal - 3, safeTotal - 2, safeTotal - 1, safeTotal];
  }
  if (safePage === safeTotal - 3) {
    return [1, 'ellipsis-left', safeTotal - 4, safeTotal - 3, safeTotal - 2, safeTotal - 1, safeTotal];
  }
  return [1, 'ellipsis-left', safePage - 1, safePage, safePage + 1, 'ellipsis-right', safeTotal];
}

type PaginationBarProps = {
  /** 1-based active page number */
  page: number;
  totalPages: number;
  disabled?: boolean;
  onChangePage: (page: number) => void;
};

/**
 * Floating pill pagination bar matching the clean circular active indicator design:
 *   <   1   2   3   4   (5)   ...   99   >
 * Tapping any "..." ellipsis opens a centered numeric jump-to-page input modal.
 */
export function PaginationBar({
  page,
  totalPages,
  disabled = false,
  onChangePage,
}: PaginationBarProps) {
  const theme = useRoleTheme();
  const { width } = useWindowDimensions();
  const compact = width < 360 || totalPages >= 1000;
  const safeTotal = Math.max(1, Math.floor(totalPages));
  const safePage = Math.max(1, Math.min(safeTotal, Math.floor(page)));

  const [jumpOpen, setJumpOpen] = useState(false);
  const [pageInput, setPageInput] = useState('');
  const [invalidInput, setInvalidInput] = useState(false);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  if (safeTotal <= 1) return null;

  const tokens = buildPaginationTokens(safePage, safeTotal, compact);
  const prevDisabled = disabled || safePage <= 1;
  const nextDisabled = disabled || safePage >= safeTotal;

  const selectPage = (target: number) => {
    if (disabled) return;
    const clamped = Math.max(1, Math.min(safeTotal, target));
    if (clamped === safePage) return;
    hapticSelection();
    onChangePage(clamped);
  };

  const openJump = () => {
    if (disabled) return;
    hapticLight();
    setPageInput(String(safePage));
    setInvalidInput(false);
    setJumpOpen(true);
  };

  const closeJump = () => {
    Keyboard.dismiss();
    setJumpOpen(false);
  };

  const submitJump = () => {
    const zeroBased = parseWorkshopTaskPage(pageInput, safeTotal);
    if (zeroBased === undefined) {
      setInvalidInput(true);
      return;
    }
    const target = zeroBased + 1;
    closeJump();
    if (target !== safePage) {
      hapticSelection();
      onChangePage(target);
    }
  };

  return (
    <View style={styles.outerWrap}>
      <View style={[styles.pillBar, { backgroundColor: theme.surface, borderColor: theme.border }]} accessibilityRole="tablist" accessibilityLabel="Phân trang">
        <Pressable
          style={({ pressed }) => [
            styles.arrowBtn,
            prevDisabled && styles.arrowBtnDisabled,
            pressed && !prevDisabled && styles.pressed,
          ]}
          disabled={prevDisabled}
          onPress={() => selectPage(safePage - 1)}
          accessibilityRole="button"
          accessibilityLabel="Trang trước"
          accessibilityState={{ disabled: prevDisabled }}
          hitSlop={6}
        >
          <Ionicons
            name="chevron-back"
            size={18}
            color={prevDisabled ? theme.placeholder : theme.ink}
          />
        </Pressable>

        <View style={styles.numbersRow}>
          {tokens.map((token) => {
            if (token === 'ellipsis-left' || token === 'ellipsis-right') {
              return (
                <Pressable
                  key={token}
                  style={({ pressed }) => [styles.ellipsisBtn, pressed && { backgroundColor: theme.mist2 }]}
                  disabled={disabled}
                  onPress={openJump}
                  accessibilityRole="button"
                  accessibilityLabel={`Nhập số trang từ 1 đến ${safeTotal}`}
                  hitSlop={4}
                >
                  <Text style={[styles.ellipsisText, { color: theme.muted }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
                    ...
                  </Text>
                </Pressable>
              );
            }

            const active = token === safePage;
            return (
              <Pressable
                key={`page-${token}`}
                style={({ pressed }) => [
                  styles.pageSlot,
                  pressed && !active && styles.pressed,
                ]}
                disabled={disabled}
                onPress={() => selectPage(token)}
                accessibilityRole="button"
                accessibilityLabel={`Trang ${token}`}
                accessibilityState={{ selected: active, disabled }}
                hitSlop={3}
              >
                {active ? (
                  <View style={[styles.activeHalo, { backgroundColor: theme.softActive }]}>
                    <View style={[styles.activeCircle, { backgroundColor: theme.primary }]}>
                      <Text
                        style={[styles.activeNumberText, { color: theme.onPrimary }]}
                        numberOfLines={1}
                        maxFontSizeMultiplier={MOTION.maxFontScale}
                      >
                        {token}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <Text
                    style={[styles.numberText, { color: theme.ink }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={MOTION.maxFontScale}
                  >
                    {token}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.arrowBtn,
            nextDisabled && styles.arrowBtnDisabled,
            pressed && !nextDisabled && styles.pressed,
          ]}
          disabled={nextDisabled}
          onPress={() => selectPage(safePage + 1)}
          accessibilityRole="button"
          accessibilityLabel="Trang sau"
          accessibilityState={{ disabled: nextDisabled }}
          hitSlop={6}
        >
          <Ionicons
            name="chevron-forward"
            size={18}
            color={nextDisabled ? theme.placeholder : theme.ink}
          />
        </Pressable>
      </View>

      {jumpOpen && (
        <Modal
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={closeJump}
          onShow={() => inputRef.current?.focus()}
        >
          <KeyboardAvoidingView
            style={[styles.backdrop, { backgroundColor: theme.backdrop }]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <Pressable style={StyleSheet.absoluteFill} onPress={closeJump} accessibilityLabel="Đóng ô nhập số trang" />
            <View style={[styles.dialog, { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }]} accessibilityViewIsModal>
              <Text style={[styles.heading, { color: theme.ink }]} accessibilityRole="header">
                Chuyển đến trang
              </Text>
              <Text style={[styles.hint, { color: theme.muted }]}>Nhập số trang từ 1 đến {safeTotal}.</Text>
              <TextInput
                ref={inputRef}
                style={[styles.input, { borderColor: theme.border, backgroundColor: theme.mist, color: theme.ink }, invalidInput && styles.inputError]}
                accessibilityLabel="Số trang"
                placeholder={`1 – ${safeTotal}`}
                placeholderTextColor={theme.muted}
                value={pageInput}
                onChangeText={(value) => {
                  setPageInput(value.replace(/[^\d]/g, ''));
                  setInvalidInput(false);
                }}
                keyboardType="number-pad"
                inputMode="numeric"
                selectTextOnFocus
                returnKeyType="go"
                onSubmitEditing={submitJump}
              />
              {invalidInput && (
                <Text style={[styles.error, { color: theme.error }]} accessibilityRole="alert">
                  Số trang phải là số nguyên từ 1 đến {safeTotal}.
                </Text>
              )}
              <View style={styles.actions}>
                <Pressable
                  style={({ pressed }) => [styles.cancelBtn, { backgroundColor: theme.mist }, pressed && styles.pressed]}
                  accessibilityRole="button"
                  onPress={closeJump}
                >
                  <Text style={[styles.cancelLabel, { color: theme.ink }]}>Hủy</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.submitBtn, { backgroundColor: theme.primary }, pressed && styles.pressed]}
                  accessibilityRole="button"
                  onPress={submitJump}
                >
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
  outerWrap: {
    ...STAFF_CONTENT,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  pillBar: {
    width: '100%',
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    ...SHADOWS.card,
  },
  arrowBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowBtnDisabled: {
    opacity: 0.36,
  },
  numbersRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  pageSlot: {
    minWidth: 30,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  numberText: {
    fontFamily: FONTS.semibold,
    fontSize: 13.5,
    color: COLORS.ink,
    textAlign: 'center',
  },
  activeHalo: {
    borderRadius: RADIUS.pill,
    padding: 3,
    backgroundColor: 'rgba(119, 178, 189, 0.28)',
  },
  activeCircle: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: 8,
    borderRadius: 16,
    backgroundColor: COLORS.peacock,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeNumberText: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    color: COLORS.white,
    textAlign: 'center',
  },
  ellipsisBtn: {
    minWidth: 30,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  ellipsisBtnPressed: {
    backgroundColor: COLORS.mist2,
  },
  ellipsisText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    letterSpacing: 1,
    color: COLORS.muted,
    marginTop: -4,
  },
  pressed: {
    opacity: 0.65,
  },

  // Jump-to-page modal
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.backdrop,
    padding: SPACING.lg,
  },
  dialog: {
    width: '100%',
    maxWidth: 340,
    padding: SPACING.lg,
    gap: SPACING.sm,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.surface,
    ...SHADOWS.modal,
  },
  heading: {
    fontFamily: FONTS.extraBold,
    color: COLORS.ink,
    fontSize: 18,
  },
  hint: {
    fontFamily: FONTS.medium,
    color: COLORS.muted,
    fontSize: 13,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.border,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.mist,
    paddingHorizontal: SPACING.md,
    fontFamily: FONTS.bold,
    fontSize: 17,
    color: COLORS.ink,
  },
  inputError: {
    borderColor: COLORS.error,
  },
  error: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: COLORS.error,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
    marginTop: 4,
  },
  cancelBtn: {
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelLabel: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.ink,
  },
  submitBtn: {
    minHeight: 44,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.peacock,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitLabel: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.white,
  },
});
