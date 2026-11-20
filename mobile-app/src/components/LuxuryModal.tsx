// src/components/LuxuryModal.tsx
import React, {
  createContext,
  useCallback,
  useContext,
  useState,
} from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../theme/tokens';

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
  const [visible, setVisible] = useState(false);
  const [modalOptions, setModalOptions] = useState<ShowLuxuryModalOptions | null>(
    null
  );

  const [fadeAnim] = useState(() => new Animated.Value(0));
  const [scaleAnim] = useState(() => new Animated.Value(0.92));

  const showModal = useCallback(
    (options: ShowLuxuryModalOptions) => {
      setModalOptions(options);
      setVisible(true);
      fadeAnim.setValue(0);
      scaleAnim.setValue(0.92);

      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          damping: 18,
          stiffness: 220,
          mass: 0.8,
          useNativeDriver: true,
        }),
      ]).start();
    },
    [fadeAnim, scaleAnim]
  );

  const hideModal = useCallback(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 0.94,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setVisible(false);
      setModalOptions(null);
    });
  }, [fadeAnim, scaleAnim]);

  const handleActionPress = (action?: LuxuryModalAction) => {
    hideModal();
    if (action?.onPress) {
      setTimeout(() => {
        action.onPress?.();
      }, 160);
    }
  };

  const renderHeaderIcon = (type: LuxuryModalType) => {
    if (type === 'success') {
      return (
        <View style={[styles.iconCircle, { backgroundColor: COLORS.successSoft }]}>
          <Ionicons name="checkmark-sharp" size={28} color={COLORS.success} />
        </View>
      );
    }
    if (type === 'error') {
      return (
        <View style={[styles.iconCircle, { backgroundColor: COLORS.errorSoft }]}>
          <Ionicons name="alert-outline" size={28} color={COLORS.error} />
        </View>
      );
    }
    return (
      <View style={[styles.iconCircle, { backgroundColor: COLORS.brandBlueSoft }]}>
        <Ionicons name="help-outline" size={28} color={COLORS.blue} />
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

  const nowFormatted = new Date().toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return (
    <LuxuryModalContext.Provider value={{ showModal, hideModal }}>
      {children}

      <Modal
        visible={visible}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => {
          if (modalOptions?.dismissable !== false) hideModal();
        }}
      >
        <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (modalOptions?.dismissable !== false) hideModal();
            }}
          />

          {modalOptions && (
            <Animated.View
              style={[
                styles.modalContainer,
                SHADOWS.modal,
                {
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
                  {renderHeaderIcon(modalOptions.type)}
                  <Text accessibilityRole="header" style={styles.titleText}>{modalOptions.title}</Text>
                  {modalOptions.message ? (
                    <Text style={styles.messageText}>{modalOptions.message}</Text>
                  ) : null}
                </View>

                {modalOptions.receipt && (
                  <View style={styles.receiptCard}>
                    <View style={styles.receiptHeader}>
                      <View style={styles.receiptHeaderText}>
                        <Text style={styles.receiptCodeLabel}>MÃ PHIẾU ĐIỆN TỬ</Text>
                        <Text style={styles.receiptCodeValue} selectable>
                          {modalOptions.receipt.code}
                        </Text>
                      </View>
                      {modalOptions.receipt.badgeText ? (
                        <View style={styles.receiptBadge}>
                          <Text style={styles.receiptBadgeText}>
                            {modalOptions.receipt.badgeText}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={styles.dashedDivider} />

                    <View style={styles.primaryBox}>
                      <Text style={styles.primaryLabel}>
                        {modalOptions.receipt.primaryLabel}
                      </Text>
                      <Text style={styles.primaryValue}>
                        {modalOptions.receipt.primaryValue}
                      </Text>
                    </View>

                    <View style={styles.dashedDivider} />

                    <View style={styles.rowsContainer}>
                      {modalOptions.receipt.rows.map((row, index) => (
                        <View key={`${row.label}-${index}`} style={styles.receiptRow}>
                          <Text style={styles.rowLabel}>{row.label}</Text>
                          <Text
                            style={[
                              styles.rowValue,
                              row.highlight && styles.rowValueHighlight,
                            ]}
                          >
                            {row.value}
                          </Text>
                        </View>
                      ))}
                    </View>

                    <View style={styles.dashedDivider} />

                    <View style={styles.receiptFooter}>
                      <Ionicons
                        name="time-outline"
                        size={13}
                        color={COLORS.muted}
                      />
                      <Text style={styles.timestampText}>
                        Thời gian ghi nhận:{' '}
                        {modalOptions.receipt.timestamp || nowFormatted}
                      </Text>
                    </View>
                  </View>
                )}
              </ScrollView>

              {/* Cụm nút hành động */}
              <View
                style={[
                  styles.actionsRow,
                  defaultActions.length > 1 && styles.actionsRowMultiple,
                ]}
              >
                {defaultActions.map((act, idx) => {
                  const isSecondary = act.variant === 'secondary';
                  const isDanger = act.variant === 'danger';
                  return (
                    <TouchableOpacity
                      key={`${act.label}-${idx}`}
                      activeOpacity={0.85}
                      style={[
                        styles.actionBtn,
                        defaultActions.length > 1 && { flex: 1 },
                        isSecondary
                          ? styles.actionBtnSecondary
                          : isDanger
                          ? styles.actionBtnDanger
                          : styles.actionBtnPrimary,
                      ]}
                      accessibilityRole="button"
                      onPress={() => handleActionPress(act)}
                    >
                      <Text
                        style={[
                          styles.actionBtnText,
                          isSecondary
                            ? styles.actionBtnTextSecondary
                            : styles.actionBtnTextPrimary,
                        ]}
                      >
                        {act.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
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
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.modal,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xxl,
    paddingBottom: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  modalBody: { flexGrow: 0, flexShrink: 1 },
  headerWrap: {
    alignItems: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  titleText: {
    fontFamily: FONTS.extraBold,
    fontSize: 20,
    letterSpacing: -0.3,
    color: COLORS.text,
    textAlign: 'center',
    lineHeight: 26,
  },
  messageText: {
    marginTop: SPACING.sm,
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.muted,
    textAlign: 'center',
  },
  receiptCard: {
    marginTop: SPACING.lg,
    backgroundColor: COLORS.mist,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  receiptHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  receiptHeaderText: {
    flexBasis: 174,
    flexGrow: 1,
    flexShrink: 1,
  },
  receiptCodeLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    color: COLORS.muted,
    letterSpacing: 1.1,
  },
  receiptCodeValue: {
    fontFamily: FONTS.extraBold,
    fontSize: 15,
    letterSpacing: -0.2,
    color: COLORS.text,
    marginTop: 3,
  },
  receiptBadge: {
    backgroundColor: COLORS.ink,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  receiptBadgeText: {
    fontFamily: FONTS.extraBold,
    color: COLORS.white,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  dashedDivider: {
    height: 1,
    borderWidth: 0.8,
    borderColor: COLORS.line,
    borderStyle: 'dashed',
    marginVertical: SPACING.md,
  },
  primaryBox: {
    backgroundColor: COLORS.white,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  primaryLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    color: COLORS.muted,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  primaryValue: {
    fontFamily: FONTS.extraBold,
    fontSize: 15,
    color: COLORS.brandBlue,
    marginTop: 3,
  },
  rowsContainer: {
    gap: 10,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  rowLabel: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.muted,
    flex: 0.9,
  },
  rowValue: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.text,
    textAlign: 'right',
    flex: 1.5,
  },
  rowValueHighlight: {
    fontSize: 13,
    fontFamily: FONTS.extraBold,
    color: COLORS.brandBlue,
  },
  receiptFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  timestampText: {
    fontFamily: FONTS.semibold,
    fontSize: 11,
    color: COLORS.muted,
  },
  actionsRow: {
    marginTop: SPACING.xl,
  },
  actionsRowMultiple: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  actionBtn: {
    minHeight: 50,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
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
    backgroundColor: COLORS.white,
    borderColor: COLORS.line,
  },
  actionBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
  },
  actionBtnTextPrimary: {
    color: COLORS.white,
  },
  actionBtnTextSecondary: {
    color: COLORS.text,
  },
});
