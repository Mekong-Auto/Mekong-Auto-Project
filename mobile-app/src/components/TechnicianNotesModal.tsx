// src/components/TechnicianNotesModal.tsx
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { FONTS, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import { useRoleTheme, useThemedStyles, type ThemedColors } from '../theme/RoleThemeContext';
import { FilterChip, InlineNotice, StaffButton } from './ui/StaffPrimitives';

type TechGrade = 'GOOD' | 'WATCH' | 'REPLACE';

const TECH_GRADES: {
  key: TechGrade;
  label: string;
  prefix: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  tone: 'success' | 'warning' | 'danger';
}[] = [
  { key: 'GOOD', label: 'Đạt chuẩn', prefix: '[Đạt chuẩn]', icon: 'checkmark-circle-outline', tone: 'success' },
  { key: 'WATCH', label: 'Theo dõi', prefix: '[Cần theo dõi]', icon: 'alert-circle-outline', tone: 'warning' },
  { key: 'REPLACE', label: 'Nên thay', prefix: '[Khuyến nghị thay]', icon: 'warning-outline', tone: 'danger' },
];

const TECH_TEMPLATES = [
  'Đã thay dầu & lọc nhớt',
  'Má phanh còn tốt',
  'Cần báo cố vấn thay phụ tùng',
  'Đã chạy thử ổn định',
  'Đã vệ sinh khoang máy',
] as const;

export interface TechnicianNotesModalProps {
  visible: boolean;
  taskName?: string;
  initialNotes: string;
  saving: boolean;
  error: string;
  onClose: () => void;
  onSave: (notes: string) => void;
}

export function TechnicianNotesModal({
  visible,
  taskName,
  initialNotes,
  saving,
  error,
  onClose,
  onSave,
}: TechnicianNotesModalProps) {
  const theme = useRoleTheme();
  const styles = useThemedStyles(createStyles);
  const [draft, setDraft] = useState(initialNotes);
  const [grade, setGrade] = useState<TechGrade | null>(null);

  const applyGradePrefix = (target: TechGrade) => {
    const chosen = TECH_GRADES.find((g) => g.key === target);
    const next = grade === target ? null : target;
    setGrade(next);
    setDraft((prev) => {
      const stripped = prev
        .replace(/^\[(Đạt chuẩn|Cần theo dõi|Khuyến nghị thay)\]\s*/i, '')
        .trimStart();
      if (!next || !chosen) return stripped;
      return stripped ? `${chosen.prefix} ${stripped}` : `${chosen.prefix} `;
    });
  };

  const toggleTemplate = (tpl: string) => {
    setDraft((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return tpl;
      if (trimmed.toLowerCase().includes(tpl.toLowerCase())) {
        return trimmed
          .split(/\s*;\s*/)
          .filter((part) => part.toLowerCase() !== tpl.toLowerCase())
          .join('; ');
      }
      if (/^\[(Đạt chuẩn|Cần theo dõi|Khuyến nghị thay)\]$/.test(trimmed)) {
        return `${trimmed} ${tpl}`;
      }
      return `${trimmed.replace(/[;\s]+$/, '')}; ${tpl}`;
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.notesBackdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Đóng hộp ghi chú"
        />
        <View style={[styles.notesModalCard, { borderColor: theme.line }]} accessibilityViewIsModal>
          <View style={styles.notesModalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.notesModalTitle, { color: theme.ink }]}>Ghi chú kỹ thuật</Text>
              {!!taskName && (
                <Text style={[styles.notesModalSub, { color: theme.muted }]} numberOfLines={1}>
                  {taskName}
                </Text>
              )}
            </View>
            <TouchableOpacity
              style={[styles.notesCloseBtn, { backgroundColor: theme.mist2 }]}
              onPress={onClose}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
            >
              <Ionicons name="close" size={20} color={theme.ink} />
            </TouchableOpacity>
          </View>

          <View style={styles.notesQuickSection}>
            <Text style={[styles.notesQuickLabel, { color: theme.muted }]}>
              Mức đánh giá tình trạng
            </Text>
            <View style={styles.gradeRow}>
              {TECH_GRADES.map((g) => (
                <FilterChip
                  key={g.key}
                  label={g.label}
                  icon={g.icon}
                  tone={g.tone}
                  flex
                  selected={grade === g.key}
                  disabled={saving}
                  onPress={() => applyGradePrefix(g.key)}
                />
              ))}
            </View>

            <Text style={[styles.notesQuickLabel, { color: theme.muted, marginTop: 4 }]}>
              Mẫu ghi nhanh 1 chạm
            </Text>
            <View style={styles.templateWrap}>
              {TECH_TEMPLATES.map((tpl) => (
                <FilterChip
                  key={tpl}
                  label={tpl}
                  toggleIcon
                  selected={draft.toLowerCase().includes(tpl.toLowerCase())}
                  disabled={saving}
                  onPress={() => toggleTemplate(tpl)}
                />
              ))}
            </View>
          </View>

          <TextInput
            style={[
              styles.notesInput,
              { backgroundColor: theme.mist, borderColor: theme.borderInput, color: theme.ink },
            ]}
            multiline
            maxLength={4000}
            textAlignVertical="top"
            placeholder="Nhập kết quả kiểm tra, tình trạng linh kiện hoặc lưu ý bàn giao QC…"
            placeholderTextColor={theme.muted}
            value={draft}
            onChangeText={setDraft}
            editable={!saving}
            accessibilityLabel="Nội dung ghi chú kỹ thuật"
          />
          <Text style={[styles.notesCounter, { color: theme.muted }]}>
            {draft.trim().length}/4.000 ký tự
          </Text>
          {!!error && <InlineNotice tone="error" role="alert" message={error} />}

          <View style={styles.notesModalActions}>
            <StaffButton
              variant="outline"
              size="md"
              label="Hủy"
              disabled={saving}
              style={{ flex: 1 }}
              onPress={onClose}
            />
            <StaffButton
              variant="primary"
              size="md"
              label="Lưu ghi chú"
              loading={saving}
              style={{ flex: 1.4 }}
              onPress={() => onSave(draft)}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (COLORS: ThemedColors) =>
  StyleSheet.create({
    notesBackdrop: {
      flex: 1,
      backgroundColor: COLORS.backdrop,
      justifyContent: 'center',
      paddingHorizontal: SPACING.lg,
    },
    notesModalCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      gap: SPACING.md,
      borderWidth: 1,
      borderColor: COLORS.line,
      ...SHADOWS.modal,
    },
    notesModalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    notesModalTitle: {
      fontFamily: FONTS.extraBold,
      fontSize: 18,
      color: COLORS.ink,
    },
    notesModalSub: {
      fontFamily: FONTS.medium,
      fontSize: 13,
      color: COLORS.muted,
      marginTop: 2,
    },
    notesCloseBtn: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    notesQuickSection: {
      gap: 6,
    },
    notesQuickLabel: {
      fontFamily: FONTS.bold,
      fontSize: 12,
    },
    gradeRow: {
      flexDirection: 'row',
      gap: 6,
    },
    templateWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    notesInput: {
      minHeight: 112,
      maxHeight: 200,
      borderWidth: 1,
      borderRadius: RADIUS.md,
      padding: 12,
      fontFamily: FONTS.medium,
      fontSize: 14,
      lineHeight: 20,
    },
    notesCounter: {
      fontFamily: FONTS.medium,
      fontSize: 12,
      textAlign: 'right',
      marginTop: -6,
    },
    notesModalActions: {
      flexDirection: 'row',
      gap: SPACING.sm,
    },
  });
