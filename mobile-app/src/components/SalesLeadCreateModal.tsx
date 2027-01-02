import React, { useState } from 'react';
import {
  ActivityIndicator,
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { Lead } from '../types/database';
import {
  formatSalesError,
  SALES_VEHICLE_MODELS,
  salesService,
  type CreateLeadDraft,
} from '../services/salesService';
import { AUTOMOTIVE, COLORS, FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { formatVndInput, parseVndInput } from '../utils/currencyInput';
import { MotionPressable } from './MotionPrimitives';

const LEAD_SOURCES: { value: Lead['source']; label: string }[] = [
  { value: 'SHOWROOM_DIRECT', label: 'Tại showroom' },
  { value: 'HOTLINE', label: 'Hotline' },
  { value: 'WEB_PORTAL', label: 'Website' },
  { value: 'FACEBOOK', label: 'Facebook' },
  { value: 'EVENT', label: 'Sự kiện' },
  { value: 'REFERRAL', label: 'Giới thiệu' },
];

const MODEL_ENTRIES = Object.entries(SALES_VEHICLE_MODELS).map(([id, name]) => ({
  id: Number(id),
  name: name.replace(/^Toyota\s+/i, ''),
}));

function parseOptionalBudget(value: string): number | undefined {
  if (!value.trim()) return undefined;
  return parseVndInput(value, NaN);
}

export interface SalesLeadInitialValues {
  customerId?: string;
  fullName?: string;
  phone?: string;
  email?: string;
}

export function SalesLeadCreateModal({
  visible,
  initialValues,
  onClose,
  onCreated,
  onDismiss,
}: {
  visible: boolean;
  initialValues?: SalesLeadInitialValues | null;
  onClose: () => void;
  onCreated: (lead: Lead) => void;
  onDismiss?: () => void;
}) {
  const theme = useRoleTheme();
  const insets = useSafeAreaInsets();
  const [linkedCustomerId, setLinkedCustomerId] = useState<string | undefined>(undefined);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [modelId, setModelId] = useState<number>(1);
  const [source, setSource] = useState<Lead['source']>('SHOWROOM_DIRECT');
  const [budgetMinInput, setBudgetMinInput] = useState('');
  const [budgetMaxInput, setBudgetMaxInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [appliedInitial, setAppliedInitial] = useState<SalesLeadInitialValues | null | undefined>(null);

  if (visible && initialValues && initialValues !== appliedInitial) {
    setAppliedInitial(initialValues);
    setLinkedCustomerId(initialValues.customerId);
    setFullName(initialValues.fullName ?? '');
    setPhone(initialValues.phone ?? '');
    setEmail(initialValues.email ?? '');
    setError('');
  } else if (!visible && appliedInitial !== null) {
    setAppliedInitial(null);
    setLinkedCustomerId(undefined);
  }

  const resetForm = () => {
    setLinkedCustomerId(undefined);
    setFullName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setModelId(1);
    setSource('SHOWROOM_DIRECT');
    setBudgetMinInput('');
    setBudgetMaxInput('');
    setError('');
  };

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setError('');
    const budgetMin = parseOptionalBudget(budgetMinInput);
    const budgetMax = parseOptionalBudget(budgetMaxInput);
    if (budgetMin !== undefined && Number.isNaN(budgetMin)) {
      setError('Ngân sách tối thiểu không hợp lệ.');
      return;
    }
    if (budgetMax !== undefined && Number.isNaN(budgetMax)) {
      setError('Ngân sách tối đa không hợp lệ.');
      return;
    }

    const draft: CreateLeadDraft = {
      ...(linkedCustomerId ? { customerId: linkedCustomerId } : {}),
      contactFullName: fullName,
      contactPhone: phone,
      contactEmail: email.trim() || undefined,
      contactAddress: address.trim() || undefined,
      interestedModelId: modelId,
      source,
      budgetMin,
      budgetMax,
    };

    setSubmitting(true);
    try {
      const created = await salesService.createLead(draft);
      resetForm();
      onCreated(created);
    } catch (reason) {
      setError(formatSalesError(reason, 'Không thể tạo khách hàng tiềm năng lúc này.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onDismiss={Platform.OS === 'ios' ? onDismiss : undefined}
      onRequestClose={handleClose}
    >
      <View style={[styles.screen, { backgroundColor: theme.canvas }]} accessibilityViewIsModal>
        <View style={[styles.header, { paddingTop: insets.top + SPACING.md, backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng biểu mẫu tạo Lead"
            disabled={submitting}
            onPress={handleClose}
            style={[styles.iconButton, { backgroundColor: theme.mist }]}
          >
            <Ionicons name="close" size={23} color={theme.ink} />
          </Pressable>
          <View style={styles.headerText}>
            <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>Thêm khách tiềm năng</Text>
            <Text style={[styles.secondary, { color: theme.muted }]}>Tự động chấm điểm AI khi tạo</Text>
          </View>
        </View>

        <KeyboardAvoidingView
          style={styles.fill}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.sectionTitle, { color: theme.ink }]}>Thông tin liên hệ</Text>
              {linkedCustomerId && (
                <View style={[styles.linkedBadge, { backgroundColor: theme.soft, borderColor: theme.border }]}>
                  <Ionicons name="link-outline" size={15} color={theme.primaryDark} accessible={false} />
                  <Text style={[styles.linkedBadgeText, { color: theme.primaryDark }]}>
                    Đang liên kết sẵn với hồ sơ khách hàng từ danh bạ
                  </Text>
                </View>
              )}

              <Text style={[styles.label, { color: theme.ink }]}>Họ và tên khách hàng *</Text>
              <TextInput
                style={[styles.input, { borderColor: theme.line, backgroundColor: theme.mist, color: theme.ink }]}
                accessibilityLabel="Họ và tên khách hàng"
                placeholder="VD: Nguyễn Minh Anh"
                placeholderTextColor={theme.muted}
                value={fullName}
                onChangeText={(value) => { setFullName(value); setError(''); }}
                editable={!submitting}
                maxLength={160}
              />

              <Text style={[styles.label, { color: theme.ink }]}>Số điện thoại *</Text>
              <TextInput
                style={[styles.input, { borderColor: theme.line, backgroundColor: theme.mist, color: theme.ink }]}
                accessibilityLabel="Số điện thoại khách hàng"
                placeholder="VD: 0909123456"
                placeholderTextColor={theme.muted}
                keyboardType="phone-pad"
                value={phone}
                onChangeText={(value) => { setPhone(value); setError(''); }}
                editable={!submitting}
                maxLength={20}
              />

              <Text style={[styles.label, { color: theme.ink }]}>Email (tùy chọn)</Text>
              <TextInput
                style={[styles.input, { borderColor: theme.line, backgroundColor: theme.mist, color: theme.ink }]}
                accessibilityLabel="Email khách hàng"
                placeholder="VD: minhanh@email.com"
                placeholderTextColor={theme.muted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                value={email}
                onChangeText={(value) => { setEmail(value); setError(''); }}
                editable={!submitting}
                maxLength={128}
              />

              <Text style={[styles.label, { color: theme.ink }]}>Địa chỉ (tùy chọn)</Text>
              <TextInput
                style={[styles.input, { borderColor: theme.line, backgroundColor: theme.mist, color: theme.ink }]}
                accessibilityLabel="Địa chỉ liên hệ"
                placeholder="VD: Biên Hòa, Đồng Nai"
                placeholderTextColor={theme.muted}
                value={address}
                onChangeText={(value) => { setAddress(value); setError(''); }}
                editable={!submitting}
                maxLength={500}
              />
            </View>

            <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.sectionTitle, { color: theme.ink }]}>Nhu cầu mua xe</Text>

              <Text style={[styles.label, { color: theme.ink }]}>Dòng xe quan tâm *</Text>
              <View style={styles.chipWrap}>
                {MODEL_ENTRIES.map((model) => {
                  const selected = modelId === model.id;
                  return (
                    <TouchableOpacity
                      key={model.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected, disabled: submitting }}
                      disabled={submitting}
                      style={[
                        styles.chip,
                        { borderColor: theme.line, backgroundColor: theme.mist },
                        selected && { backgroundColor: theme.soft, borderColor: theme.accent, borderWidth: 1.5 },
                      ]}
                      onPress={() => setModelId(model.id)}
                    >
                      <Text style={[styles.chipText, { color: theme.ink }, selected && { color: theme.primaryDark, fontFamily: FONTS.bold }]}>
                        {model.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.label, { color: theme.ink }]}>Nguồn khách hàng *</Text>
              <View style={styles.chipWrap}>
                {LEAD_SOURCES.map((item) => {
                  const selected = source === item.value;
                  return (
                    <TouchableOpacity
                      key={item.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected, disabled: submitting }}
                      disabled={submitting}
                      style={[
                        styles.chip,
                        { borderColor: theme.line, backgroundColor: theme.mist },
                        selected && { backgroundColor: theme.soft, borderColor: theme.accent, borderWidth: 1.5 },
                      ]}
                      onPress={() => setSource(item.value)}
                    >
                      <Text style={[styles.chipText, { color: theme.ink }, selected && { color: theme.primaryDark, fontFamily: FONTS.bold }]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.budgetRow}>
                <View style={styles.budgetCol}>
                  <Text style={[styles.label, { color: theme.ink }]}>Ngân sách từ (VNĐ)</Text>
                  <TextInput
                    style={[styles.input, styles.moneyInput, { borderColor: theme.line, backgroundColor: theme.mist, color: theme.ink }]}
                    accessibilityLabel="Ngân sách tối thiểu"
                    placeholder="VD: 700.000.000"
                    placeholderTextColor={theme.muted}
                    keyboardType="numeric"
                    value={budgetMinInput}
                    onChangeText={(value) => { setBudgetMinInput(formatVndInput(value)); setError(''); }}
                    editable={!submitting}
                  />
                </View>
                <View style={styles.budgetCol}>
                  <Text style={[styles.label, { color: theme.ink }]}>Đến (VNĐ)</Text>
                  <TextInput
                    style={[styles.input, styles.moneyInput, { borderColor: theme.line, backgroundColor: theme.mist, color: theme.ink }]}
                    accessibilityLabel="Ngân sách tối đa"
                    placeholder="VD: 950.000.000"
                    placeholderTextColor={theme.muted}
                    keyboardType="numeric"
                    value={budgetMaxInput}
                    onChangeText={(value) => { setBudgetMaxInput(formatVndInput(value)); setError(''); }}
                    editable={!submitting}
                  />
                </View>
              </View>
            </View>

            {error !== '' && (
              <View style={[styles.errorBox, { backgroundColor: theme.errorSoft, borderColor: theme.errorBg }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
                <Ionicons name="alert-circle-outline" size={16} color={theme.error} />
                <Text style={[styles.errorText, { color: theme.error }]}>{error}</Text>
              </View>
            )}

            <MotionPressable
              haptic="medium"
              contentStyle={[styles.submitBtn, { backgroundColor: theme.primary }, submitting && styles.submitBtnBusy]}
              accessibilityRole="button"
              accessibilityState={{ disabled: submitting, busy: submitting }}
              disabled={submitting}
              onPress={() => void handleSubmit()}
            >
              {submitting ? (
                <>
                  <ActivityIndicator color={COLORS.white} />
                  <Text style={styles.submitBtnText}>Đang lưu & chấm điểm AI…</Text>
                </>
              ) : (
                <>
                  <Text style={styles.submitBtnText}>Tạo khách hàng tiềm năng</Text>
                  <Ionicons name="arrow-forward" size={16} color={COLORS.white} accessible={false} />
                </>
              )}
            </MotionPressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  screen: { flex: 1, backgroundColor: AUTOMOTIVE.canvas },
  header: {
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: AUTOMOTIVE.border,
  },
  headerText: { flex: 1 },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...TYPOGRAPHY.h2, color: AUTOMOTIVE.midnight },
  secondary: { ...TYPOGRAPHY.caption, color: AUTOMOTIVE.steel },
  content: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 40 },
  panel: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.border,
    padding: SPACING.lg,
    gap: SPACING.xs,
  },
  sectionTitle: { ...TYPOGRAPHY.h3, color: AUTOMOTIVE.midnight, marginBottom: SPACING.xs },
  linkedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 8,
    marginBottom: SPACING.xs,
  },
  linkedBadgeText: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
  },
  label: { ...TYPOGRAPHY.bodyBold, color: COLORS.text, marginTop: SPACING.sm },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSubtle,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontFamily: FONTS.medium,
    fontSize: 15,
    color: COLORS.text,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.surfaceSubtle,
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: COLORS.seaGlassSoft,
    borderColor: COLORS.seaGlass,
    borderWidth: 1.5,
  },
  chipText: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    color: COLORS.text,
  },
  chipTextActive: {
    color: COLORS.peacockDark,
    fontFamily: FONTS.bold,
  },
  budgetRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  budgetCol: {
    flex: 1,
    minWidth: 0,
  },
  moneyInput: {
    fontVariant: ['tabular-nums'],
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.errorSoft,
  },
  errorText: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 13,
    color: COLORS.error,
  },
  submitBtn: {
    minHeight: 52,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.brand700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  submitBtnBusy: { opacity: 0.72 },
  submitBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.white,
  },
});
