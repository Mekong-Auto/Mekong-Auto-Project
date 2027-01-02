import React, { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { TestDriveAppointment } from '../types/database';
import { formatSalesError } from '../services/salesService';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';
import { useRoleTheme } from '../theme/RoleThemeContext';

export function SalesTestDriveActions({
  status,
  initialFeedback,
  disabled,
  onUpdateStatus,
  onSaveFeedback,
}: {
  status: TestDriveAppointment['status'];
  initialFeedback?: string | null;
  disabled?: boolean;
  onUpdateStatus: (nextStatus: 'COMPLETED' | 'CANCELLED') => Promise<void>;
  onSaveFeedback: (notes: string) => Promise<void>;
}) {
  const theme = useRoleTheme();
  const [feedback, setFeedback] = useState(initialFeedback ?? '');
  const [busyAction, setBusyAction] = useState<'COMPLETED' | 'CANCELLED' | 'FEEDBACK' | null>(null);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const isBusy = Boolean(disabled || busyAction !== null);

  const runStatus = async (nextStatus: 'COMPLETED' | 'CANCELLED') => {
    if (isBusy) return;
    setError('');
    setSavedNotice(false);
    setBusyAction(nextStatus);
    try {
      await onUpdateStatus(nextStatus);
    } catch (reason) {
      setError(formatSalesError(reason, 'Không thể cập nhật trạng thái lịch lái thử.'));
    } finally {
      setBusyAction(null);
    }
  };

  const runFeedback = async () => {
    if (isBusy) return;
    if (!feedback.trim()) {
      setError('Vui lòng nhập phản hồi của khách hàng sau buổi lái thử.');
      return;
    }
    setError('');
    setSavedNotice(false);
    setBusyAction('FEEDBACK');
    try {
      await onSaveFeedback(feedback);
      setSavedNotice(true);
    } catch (reason) {
      setError(formatSalesError(reason, 'Không thể lưu phản hồi lái thử.'));
    } finally {
      setBusyAction(null);
    }
  };

  if (status === 'CANCELLED') return null;

  return (
    <View style={[styles.container, { borderTopColor: theme.line }]}>
      {status === 'SCHEDULED' && (
        <>
          <Text style={[styles.title, { color: theme.ink }]}>Cập nhật kết quả lái thử</Text>
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: theme.primary }, isBusy && styles.disabledBtn]}
              accessibilityRole="button"
              accessibilityState={{ disabled: isBusy, busy: busyAction === 'COMPLETED' }}
              disabled={isBusy}
              onPress={() => void runStatus('COMPLETED')}
            >
              {busyAction === 'COMPLETED' ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={16} color={COLORS.white} />
                  <Text style={styles.primaryBtnText}>Hoàn thành</Text>
                </>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.dangerBtn,
                { backgroundColor: theme.errorSoft, borderColor: theme.errorBg },
                isBusy && styles.disabledBtn,
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled: isBusy, busy: busyAction === 'CANCELLED' }}
              disabled={isBusy}
              onPress={() => void runStatus('CANCELLED')}
            >
              {busyAction === 'CANCELLED' ? (
                <ActivityIndicator size="small" color={theme.error} />
              ) : (
                <>
                  <Ionicons name="close-circle-outline" size={16} color={theme.error} />
                  <Text style={[styles.dangerBtnText, { color: theme.error }]}>Hủy lịch</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </>
      )}

      {status === 'COMPLETED' && (
        <>
          <Text style={[styles.title, { color: theme.ink }]}>Phản hồi khách hàng sau lái thử</Text>
          <TextInput
            style={[styles.textArea, { borderColor: theme.line, backgroundColor: theme.mist, color: theme.ink }]}
            multiline
            numberOfLines={3}
            accessibilityLabel="Phản hồi sau lái thử"
            placeholder="Ghi nhận cảm nhận lái, yêu cầu màu sắc/tài chính của khách..."
            placeholderTextColor={theme.muted}
            value={feedback}
            onChangeText={(value) => {
              setFeedback(value);
              setError('');
              setSavedNotice(false);
            }}
            editable={!isBusy}
            maxLength={1000}
          />
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: theme.primary }, isBusy && styles.disabledBtn]}
            accessibilityRole="button"
            accessibilityState={{ disabled: isBusy, busy: busyAction === 'FEEDBACK' }}
            disabled={isBusy}
            onPress={() => void runFeedback()}
          >
            {busyAction === 'FEEDBACK' ? (
              <ActivityIndicator size="small" color={COLORS.white} />
            ) : (
              <>
                <Ionicons name="chatbox-ellipses-outline" size={16} color={COLORS.white} />
                <Text style={styles.primaryBtnText}>
                  {initialFeedback ? 'Cập nhật phản hồi' : 'Lưu phản hồi lái thử'}
                </Text>
              </>
            )}
          </TouchableOpacity>
          {savedNotice && (
            <Text style={[styles.savedText, { color: theme.success }]} accessibilityLiveRegion="polite">
              Đã lưu phản hồi sau lái thử.
            </Text>
          )}
        </>
      )}

      {error !== '' && (
        <Text style={[styles.errorText, { color: theme.error }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    paddingTop: SPACING.md,
    gap: SPACING.sm,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.navy,
  },
  actionRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  primaryBtn: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.brand700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  primaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.white,
  },
  dangerBtn: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.error,
    backgroundColor: COLORS.errorSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  dangerBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.error,
  },
  disabledBtn: { opacity: 0.65 },
  textArea: {
    minHeight: 86,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSubtle,
    padding: SPACING.md,
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: COLORS.text,
  },
  savedText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.success,
  },
  errorText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.error,
  },
});
