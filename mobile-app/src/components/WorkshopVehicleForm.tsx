import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { inferWorkshopModelCode, type WorkshopVehicleDraft } from '../services/workshopIntakeService';
import { FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { useThemedColors, useThemedStyles, type ThemedColors } from '../theme/RoleThemeContext';
import { MotionPressable } from './MotionPrimitives';
import { WorkshopCustomerPicker } from './WorkshopCustomerPicker';

const emptyFields = {
  customerId: '',
  licensePlate: '',
  brand: '',
  model: '',
  productionYear: '',
  currentMileage: '',
};

const fields = [
  { key: 'licensePlate', label: 'Biển số', hint: 'Ví dụ 51A-12345', max: 16 },
  { key: 'brand', label: 'Hãng xe', hint: 'Ví dụ Toyota', max: 32 },
  { key: 'model', label: 'Mẫu xe', hint: 'Ví dụ Corolla Cross', max: 64 },
  { key: 'productionYear', label: 'Năm sản xuất', hint: 'Ví dụ 2026', max: 4, numeric: true },
  { key: 'currentMileage', label: 'ODO hiện tại (km)', hint: 'Ví dụ 12000', max: 10, numeric: true },
] as const;

function integerInput(value: string): number {
  return /^\d+$/.test(value) ? Number(value) : NaN;
}

export function WorkshopVehicleForm({
  vin,
  busy,
  onCreate,
  onCancel,
}: {
  vin: string;
  busy: boolean;
  onCreate: (draft: WorkshopVehicleDraft) => Promise<void>;
  onCancel: () => void;
}) {
  const COLORS = useThemedColors();
  const styles = useThemedStyles(createStyles);
  const [values, setValues] = useState(emptyFields);
  const [selectedCustomerMeta, setSelectedCustomerMeta] = useState<{
    fullName?: string | null;
    phone?: string | null;
  }>({});
  const [error, setError] = useState('');

  async function handleCreate() {
    setError('');
    try {
      await onCreate({
        ...values,
        vin,
        customerName: selectedCustomerMeta.fullName?.trim() || undefined,
        customerPhone: selectedCustomerMeta.phone?.trim() || undefined,
        modelCode: inferWorkshopModelCode(values.model),
        productionYear: integerInput(values.productionYear.trim()),
        currentMileage: integerInput(values.currentMileage.trim()),
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa xác nhận được hồ sơ. Hãy tra cứu lại VIN.');
    }
  }

  return (
    <View style={styles.card}>
      <Text style={[TYPOGRAPHY.h2, { color: COLORS.ink }]} accessibilityRole="header">Tạo hồ sơ xe mới</Text>
      <Text style={styles.description}>Workshop chưa có hồ sơ cho VIN {vin}. Chọn chủ xe và điền thông tin phương tiện để tiếp tục tiếp nhận.</Text>
      <WorkshopCustomerPicker
        customerId={values.customerId}
        customerName={selectedCustomerMeta.fullName}
        customerPhone={selectedCustomerMeta.phone}
        disabled={busy}
        onChangeCustomer={({ customerId, fullName, phone }) => {
          setValues((current) => ({ ...current, customerId }));
          setSelectedCustomerMeta({ fullName, phone });
          setError('');
        }}
      />
      {fields.map((field) => (
        <View key={field.key} style={styles.field}>
          <Text style={styles.label}>{field.label}</Text>
          <TextInput
            style={styles.input}
            accessibilityLabel={field.label}
            autoCapitalize={field.key === 'licensePlate' ? 'characters' : 'words'}
            autoCorrect={false}
            keyboardType={'numeric' in field ? 'number-pad' : 'default'}
            maxLength={field.max}
            placeholder={field.hint}
            placeholderTextColor={COLORS.placeholder}
            editable={!busy}
            value={values[field.key]}
            onChangeText={(value) => {
              setValues((current) => ({ ...current, [field.key]: value }));
              setError('');
            }}
          />
        </View>
      ))}
      {error !== '' && <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">{error}</Text>}
      <View style={styles.actions}>
        <TouchableOpacity style={styles.cancel} onPress={onCancel} disabled={busy} accessibilityRole="button">
          <Text style={styles.cancelLabel}>Hủy</Text>
        </TouchableOpacity>
        <MotionPressable
          haptic="medium"
          style={{ flex: 1 }}
          contentStyle={styles.submit}
          onPress={() => void handleCreate()}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Lưu hồ sơ xe"
          accessibilityState={{ busy, disabled: busy }}
        >
          {busy ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.submitLabel}>Lưu hồ sơ xe</Text>}
        </MotionPressable>
      </View>
    </View>
  );
}

const createStyles = (COLORS: ThemedColors) => StyleSheet.create({
  card: {
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.surface,
  },
  description: { ...TYPOGRAPHY.body, color: COLORS.muted, marginTop: SPACING.xs, marginBottom: SPACING.sm },
  field: { marginTop: SPACING.md, gap: SPACING.xs },
  label: { ...TYPOGRAPHY.bodyBold, color: COLORS.text },
  input: {
    ...TYPOGRAPHY.body,
    fontSize: 16,
    minHeight: 48,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSubtle,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    color: COLORS.text,
  },
  error: { ...TYPOGRAPHY.bodyBold, color: COLORS.error, marginTop: SPACING.md },
  actions: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.lg },
  cancel: {
    minHeight: 48,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.md,
  },
  submit: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.brand700,
  },
  cancelLabel: { fontFamily: FONTS.bold, color: COLORS.text },
  submitLabel: { fontFamily: FONTS.bold, color: COLORS.white, textAlign: 'center' },
});
