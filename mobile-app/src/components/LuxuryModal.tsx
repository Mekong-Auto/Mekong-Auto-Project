// src/components/LuxuryModal.tsx
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import { useActiveRoleTheme } from '../theme/RoleThemeContext';
import * as haptics from '../utils/haptics';

export type LuxuryModalType = 'success' | 'error' | 'confirm';

export interface ReceiptRow {
  label: string;
  value: string;
  highlight?: boolean;
}

export interface LuxuryReceiptData {
  code: string;
  badgeText?: string;
  primaryLabel: string;
  primaryValue: string;
  rows: ReceiptRow[];
  timestamp?: string;
}

export interface LuxuryModalAction {
  label: string;
  variant?: 'primary' | 'secondary' | 'danger';
  onPress?: () => void;
}

export interface ShowLuxuryModalOptions {
  type: LuxuryModalType;
  title: string;
  message?: string;
  receipt?: LuxuryReceiptData;
  actions?: LuxuryModalAction[];
  dismissable?: boolean;
}

interface LuxuryModalContextValue {
  showModal: (options: ShowLuxuryModalOptions) => void;
  hideModal: () => void;
}

const LuxuryModalContext = createContext<LuxuryModalContextValue | undefined>(
  undefined
);

export const useLuxuryModal = (): LuxuryModalContextValue => {
  const ctx = useContext(LuxuryModalContext);
  if (!ctx) {
    throw new Error('useLuxuryModal phải được sử dụng bên trong LuxuryModalProvider');
  }
  return ctx;
};

export const LuxuryModalProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const roleTheme = useActiveRoleTheme();
  const { width, fontScale } = useWindowDimensions();
  const stackRows = Math.min(width - 32, 446) / fontScale < 370;
  const [visible, setVisible] = useState(false);
  const [modalOptions, setModalOptions] = useState<ShowLuxuryModalOptions | null>(
    null
  );
  const dismissal = useRef<{ action?: () => void; next?: ShowLuxuryModalOptions } | null>(null);

  const [fadeAnim] = useState(() => new Animated.Value(0));
  const [scaleAnim] = useState(() => new Animated.Value(0.92));
  const reduceMotionRef = useRef(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo?.isReduceMotionEnabled?.()
      ?.then((enabled) => {
        if (active) reduceMotionRef.current = Boolean(enabled);
      })
      ?.catch(() => {});
    const sub = AccessibilityInfo?.addEventListener?.('reduceMotionChanged', (enabled) => {
      reduceMotionRef.current = Boolean(enabled);
    });
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);

  const showModal = useCallback(
    (options: ShowLuxuryModalOptions) => {
      if (dismissal.current) {
        dismissal.current.next = options;
        return;
      }
      setModalOptions(options);
      setVisible(true);
      if (options.type === 'success') haptics.hapticSuccess?.();
      else if (options.type === 'error') haptics.hapticError?.();
      else haptics.hapticWarning?.();
      const reduced = reduceMotionRef.current;
      fadeAnim.setValue(0);
      scaleAnim.setValue(reduced ? 1 : 0.94);

      if (reduced) {
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 120,
          useNativeDriver: true,
        }).start();
        return;
      }

      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          damping: 20,
          stiffness: 240,
          mass: 0.8,
          useNativeDriver: true,
        }),
      ]).start();
    },
    [fadeAnim, scaleAnim]
  );

  const finishDismissal = useCallback(() => {
    const pending = dismissal.current;
    if (!pending) return;
    dismissal.current = null;
    setModalOptions(null);
    if (pending.next) {
      showModal(pending.next);
    } else {
      pending.action?.();
    }
  }, [showModal]);

  const dismiss = useCallback((action?: () => void) => {
    if (!visible || dismissal.current) return;
    dismissal.current = { action };
    if (reduceMotionRef.current) {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 100,
        useNativeDriver: true,
      }).start(() => setVisible(false));
      return;
    }
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 140,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 0.96,
        duration: 140,
        useNativeDriver: true,
      }),
    ]).start(() => setVisible(false));
  }, [fadeAnim, scaleAnim, visible]);

  const hideModal = useCallback(() => dismiss(), [dismiss]);

  useEffect(() => {
    if (Platform.OS !== 'ios' && !visible) finishDismissal();
  }, [finishDismissal, visible]);

  const renderHeaderIcon = (type: LuxuryModalType) => {
    if (type === 'success') {
      return (
        <View style={[styles.iconCircle, { backgroundColor: roleTheme.successSoft ?? COLORS.successSoft }]}>
          <Ionicons name="checkmark-sharp" size={28} color={roleTheme.success ?? COLORS.success} />
        </View>
      );
    }
    if (type === 'error') {
      return (
        <View style={[styles.iconCircle, { backgroundColor: roleTheme.errorSoft ?? COLORS.errorSoft }]}>
          <Ionicons name="alert-outline" size={28} color={roleTheme.error ?? COLORS.error} />
        </View>
      );
    }
    return (
      <View style={[styles.iconCircle, { backgroundColor: roleTheme.soft }]}>
        <Ionicons name="help-outline" size={24} color={roleTheme.interactiveAccent ?? roleTheme.primary} />
      </View>
    );
  };

  const defaultActions: LuxuryModalAction[] =
    modalOptions?.actions && modalOptions.actions.length > 0
      ? modalOptions.actions
      : modalOptions?.type === 'confirm'
      ? [
          { label: 'Huỷ bỏ', variant: 'secondary' },
          { label: 'Xác nhận', variant: 'primary' },
        ]
      : [{ label: 'Đã hiểu', variant: 'primary' }];

  return (
    <LuxuryModalContext.Provider value={{ showModal, hideModal }}>
      {children}

      <Modal
        visible={visible}
        transparent
        animationType="none"
        statusBarTranslucent
        onDismiss={Platform.OS === 'ios' ? finishDismissal : undefined}
        onRequestClose={() => {
          if (modalOptions?.dismissable !== false) hideModal();
        }}
      >
        <Animated.View
          style={[
            styles.backdrop,
            { backgroundColor: roleTheme.backdrop ?? COLORS.backdrop, opacity: fadeAnim },
          ]}
        >
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (modalOptions?.dismissable !== false) hideModal();
            }}
          />

          {modalOptions && (
            <Animated.View
              accessibilityViewIsModal
              style={[
                styles.modalContainer,
                SHADOWS.modal,
                {
                  backgroundColor: roleTheme.surface ?? COLORS.surface,
                  borderColor: roleTheme.line ?? COLORS.line,
                  opacity: fadeAnim,
                  transform: [{ scale: scaleAnim }],
                },
              ]}
            >
              <ScrollView
                style={styles.modalBody}
                persistentScrollbar
                keyboardShouldPersistTaps="handled"
              >
                <View style={styles.headerWrap}>
                  <View style={styles.titleRow}>
                    {renderHeaderIcon(modalOptions.type)}
                    <Text
                      accessibilityRole="header"
                      style={[styles.titleText, { color: roleTheme.ink ?? COLORS.ink }]}
                    >
                      {modalOptions.title}
                    </Text>
                  </View>
                  {modalOptions.message ? (
                    <Text style={[styles.messageText, { color: roleTheme.muted ?? COLORS.muted }]}>
                      {modalOptions.message}
                    </Text>
                  ) : null}
                </View>

                {modalOptions.receipt && (
                  <View
                    style={[
                      styles.receiptCard,
                      {
                        backgroundColor: roleTheme.surfaceSubtle ?? COLORS.surfaceSubtle,
                        borderColor: roleTheme.line ?? COLORS.line,
                      },
                    ]}
                  >
                    <View style={styles.receiptHeader}>
                      <View style={styles.receiptHeaderText}>
                        <Text style={[styles.receiptCodeLabel, { color: roleTheme.muted ?? COLORS.muted }]}>Mã phiếu</Text>
                        <Text style={[styles.receiptCodeValue, { color: roleTheme.ink ?? COLORS.ink }]} selectable>
                          {modalOptions.receipt.code}
                        </Text>
                      </View>
                      {modalOptions.receipt.badgeText ? (
                        <View
                          style={[
                            styles.receiptBadge,
                            { backgroundColor: roleTheme.soft, borderColor: roleTheme.border },
                          ]}
                        >
                          <Text style={[styles.receiptBadgeText, { color: roleTheme.primaryDark }]}>
                            {modalOptions.receipt.badgeText}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={[styles.divider, { backgroundColor: roleTheme.line ?? COLORS.line }]} />

                    <View style={styles.primaryBox}>
                      <Text style={[styles.primaryLabel, { color: roleTheme.muted ?? COLORS.muted }]}>
                        {modalOptions.receipt.primaryLabel}
                      </Text>
                      <Text style={[styles.primaryValue, { color: roleTheme.ink ?? COLORS.text }]}>
                        {modalOptions.receipt.primaryValue}
                      </Text>
                    </View>

                    <View style={[styles.divider, { backgroundColor: roleTheme.line ?? COLORS.line }]} />

                    <View style={styles.rowsContainer}>
                      {modalOptions.receipt.rows.map((row, index) => (
                        <View key={`${row.label}-${index}`} style={[styles.receiptRow, stackRows && styles.stackedRow]}>
                          <Text style={[styles.rowLabel, { color: roleTheme.muted ?? COLORS.muted }, !stackRows && styles.labelColumn]}>{row.label}</Text>
                          <Text
                            style={[
                              styles.rowValue,
                              { color: roleTheme.ink ?? COLORS.text },
                              !stackRows && styles.valueColumn,
                              row.highlight && [styles.rowValueHighlight, { color: roleTheme.primaryDark }],
                            ]}
                          >
                            {row.value}
                          </Text>
                        </View>
                      ))}
                    </View>

                    {!!modalOptions.receipt.timestamp && <View style={styles.receiptFooter}>
                      <Ionicons
                        name="time-outline"
                        size={13}
                        color={roleTheme.muted ?? COLORS.muted}
                      />
                      <Text style={[styles.timestampText, { color: roleTheme.muted ?? COLORS.muted }]}>
                        Thời gian ghi nhận:{' '}
                        {modalOptions.receipt.timestamp}
                      </Text>
                    </View>}
                  </View>
                )}
              </ScrollView>

              {/* Cụm nút hành động */}
              {(() => {
                const renderActionButton = (act: LuxuryModalAction, key: string, flexGrow?: boolean) => {
                  const isSecondary = act.variant === 'secondary';
                  const isDanger = act.variant === 'danger';
                  return (
                    <TouchableOpacity
                      key={key}
                      activeOpacity={0.85}
                      style={[
                        styles.actionBtn,
                        flexGrow && { flex: 1 },
                        isSecondary
                          ? [styles.actionBtnSecondary, { backgroundColor: roleTheme.mist, borderColor: roleTheme.line }]
                          : isDanger
                          ? [
                              styles.actionBtnDanger,
                              roleTheme.isDark && {
                                backgroundColor: roleTheme.errorSoft,
                                borderColor: roleTheme.errorBg,
                              },
                            ]
                          : [styles.actionBtnPrimary, { backgroundColor: roleTheme.primary, borderColor: roleTheme.primary }],
                      ]}
                      accessibilityRole="button"
                      onPress={() => dismiss(act.onPress)}
                    >
                      <Text
                        style={[
                          styles.actionBtnText,
                          isSecondary
                            ? [styles.actionBtnTextSecondary, { color: roleTheme.ink }]
                            : isDanger && roleTheme.isDark
                            ? { color: roleTheme.error }
                            : [styles.actionBtnTextPrimary, { color: roleTheme.onPrimary ?? COLORS.white }],
                        ]}
                      >
                        {act.label}
                      </Text>
                    </TouchableOpacity>
                  );
                };

                // When 3 actions exist on normal width, render a clean 2-over-1 hierarchy
                // (2 primary/action buttons side-by-side on top + 1 dismiss/secondary full-width below)
                // so labels never cramp into 3 narrow lines.
                if (defaultActions.length === 3 && !stackRows) {
                  const secondaryIdx = defaultActions.findIndex((a) => a.variant === 'secondary');
                  const bottomIdx = secondaryIdx >= 0 ? secondaryIdx : 0;
                  const topActions = defaultActions.filter((_, idx) => idx !== bottomIdx);
                  const bottomAction = defaultActions[bottomIdx];
                  return (
                    <View style={[styles.actionsRow, styles.actionsStacked]}>
                      <View style={styles.actionsRowMultiple}>
                        {topActions.map((act, idx) =>
                          renderActionButton(act, `${act.label}-top-${idx}`, true),
                        )}
                      </View>
                      {renderActionButton(bottomAction, `${bottomAction.label}-bottom`, false)}
                    </View>
                  );
                }

                const useVerticalStack = stackRows || defaultActions.length >= 3;
                return (
                  <View
                    style={[
                      styles.actionsRow,
                      defaultActions.length > 1 &&
                        (useVerticalStack ? styles.actionsStacked : styles.actionsRowMultiple),
                    ]}
                  >
                    {defaultActions.map((act, idx) =>
                      renderActionButton(
                        act,
                        `${act.label}-${idx}`,
                        defaultActions.length > 1 && !useVerticalStack,
                      ),
                    )}
                  </View>
                );
              })()}
            </Animated.View>
          )}
        </Animated.View>
      </Modal>
    </LuxuryModalContext.Provider>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
  },
  modalContainer: {
    width: '100%',
    maxWidth: 446,
    maxHeight: '88%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.modal,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xxl,
    paddingBottom: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  modalBody: { flexGrow: 0, flexShrink: 1 },
  headerWrap: { gap: SPACING.sm },
  titleRow: { flexDirection: 'row', gap: SPACING.md, alignItems: 'center' },
  iconCircle: { width: 42, height: 42, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
  titleText: { flex: 1, fontFamily: FONTS.extraBold, fontSize: 19, lineHeight: 26, color: COLORS.ink },
  messageText: { fontFamily: FONTS.medium, fontSize: 14, lineHeight: 21, color: COLORS.muted },
  receiptCard: { marginTop: SPACING.lg, paddingHorizontal: SPACING.md, paddingVertical: SPACING.lg,
    backgroundColor: COLORS.surfaceSubtle, borderWidth: 1, borderColor: COLORS.line, borderRadius: RADIUS.lg },
  receiptHeader: { alignItems: 'flex-start', gap: SPACING.sm },
  receiptHeaderText: { alignSelf: 'stretch', gap: 3 },
  receiptCodeLabel: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.muted },
  receiptCodeValue: { fontFamily: FONTS.extraBold, fontSize: 16, lineHeight: 22, color: COLORS.ink },
  receiptBadge: {
    maxWidth: '100%',
    backgroundColor: COLORS.seaGlassSoft,
    borderWidth: 1,
    borderColor: COLORS.seaGlassBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  receiptBadgeText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.peacockDark },
  divider: { height: 1, backgroundColor: COLORS.line, marginVertical: SPACING.md },
  primaryBox: { gap: 3 },
  primaryLabel: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.muted },
  primaryValue: { fontFamily: FONTS.bold, fontSize: 16, lineHeight: 23, color: COLORS.text },
  rowsContainer: { gap: SPACING.md },
  receiptRow: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm },
  stackedRow: { flexDirection: 'column', gap: 2, alignItems: 'stretch' },
  rowLabel: { fontFamily: FONTS.medium, fontSize: 13, lineHeight: 19, color: COLORS.muted },
  labelColumn: { flex: 0.9 },
  rowValue: { fontFamily: FONTS.semibold, fontSize: 14, lineHeight: 20, color: COLORS.text },
  valueColumn: { flex: 1.4, textAlign: 'right' },
  rowValueHighlight: { color: COLORS.peacockDark, fontFamily: FONTS.bold },
  receiptFooter: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: SPACING.md },
  timestampText: { flexShrink: 1, fontFamily: FONTS.medium, fontSize: 12, color: COLORS.muted },
  actionsStacked: { gap: SPACING.sm },
  actionsRow: {
    marginTop: SPACING.xl,
  },
  actionsRowMultiple: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  actionBtn: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    borderWidth: 1,
  },
  actionBtnPrimary: {
    backgroundColor: COLORS.brand700,
    borderColor: COLORS.brand700,
  },
  actionBtnDanger: {
    backgroundColor: COLORS.error,
    borderColor: COLORS.error,
  },
  actionBtnSecondary: {
    backgroundColor: COLORS.mist,
    borderColor: COLORS.line,
  },
  actionBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    textAlign: 'center',
  },
  actionBtnTextPrimary: {
    color: COLORS.white,
  },
  actionBtnTextSecondary: {
    color: COLORS.text,
  },
});
