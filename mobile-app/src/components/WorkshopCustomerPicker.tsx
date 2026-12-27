// src/components/WorkshopCustomerPicker.tsx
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
import {
  isWorkshopId,
  workshopIntakeService,
  type WorkshopCustomerDirectoryItem,
} from '../services/workshopIntakeService';
import { FONTS, RADIUS, SPACING } from '../theme/tokens';
import { useThemedColors, useThemedStyles, type ThemedColors } from '../theme/RoleThemeContext';
import { hapticSelection } from '../utils/haptics';

type WorkshopCustomerPickerProps = {
  customerId: string;
  customerName?: string | null;
  customerPhone?: string | null;
  locked?: boolean;
  lockedReason?: string;
  disabled?: boolean;
  onChangeCustomer: (customer: {
    customerId: string;
    fullName?: string | null;
    phone?: string | null;
  }) => void;
};

export function WorkshopCustomerPicker({
  customerId,
  customerName,
  customerPhone,
  locked = false,
  lockedReason,
  disabled = false,
  onChangeCustomer,
}: WorkshopCustomerPickerProps) {
  const COLORS = useThemedColors();
  const styles = useThemedStyles(createStyles);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [results, setResults] = useState<WorkshopCustomerDirectoryItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  const hasValidId = isWorkshopId(customerId);
  const compactId = customerId.trim().length > 8 ? `…${customerId.trim().slice(-8)}` : customerId.trim();
  const displayPrimary = customerName?.trim()
    ? customerName.trim()
    : hasValidId
    ? 'Khách hàng đã liên kết trên hệ thống'
    : 'Chưa chọn khách hàng';
  const displaySecondary = [
    customerPhone?.trim() || null,
    hasValidId ? `Mã hồ sơ ${compactId}` : 'Tìm theo họ tên hoặc số điện thoại',
  ]
    .filter(Boolean)
    .join(' · ');

  async function handleSearch() {
    const clean = searchQuery.trim();
    if (!clean) {
      setSearchError('Nhập họ tên hoặc số điện thoại để tìm khách hàng.');
      return;
    }
    hapticSelection();
    setSearching(true);
    setSearchError('');
    setHasSearched(true);
    try {
      const items = await workshopIntakeService.searchCustomers(clean);
      setResults(items);
    } catch (error) {
      setResults([]);
      setSearchError(
        error instanceof Error
          ? error.message
          : 'Không tra cứu được danh bạ khách hàng. Bạn có thể thử lại hoặc nhập mã thủ công.',
      );
    } finally {
      setSearching(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.fieldLabel}>Khách hàng *</Text>

      <View
        style={[
          styles.summaryCard,
          hasValidId && styles.summaryCardSelected,
          locked && styles.summaryCardLocked,
        ]}
      >
        <View style={styles.summaryIcon}>
          <Ionicons
            name={hasValidId ? 'person-circle-outline' : 'person-add-outline'}
            size={22}
            color={hasValidId ? COLORS.peacockDark : COLORS.muted}
            accessible={false}
          />
        </View>
        <View style={styles.summaryBody}>
          <Text style={styles.summaryName} numberOfLines={1}>
            {displayPrimary}
          </Text>
          <Text style={styles.summaryMeta} numberOfLines={1}>
            {displaySecondary}
          </Text>
        </View>
        {!locked && (
          <TouchableOpacity
            style={styles.toggleSearchBtn}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={searchOpen ? 'Đóng tìm khách hàng' : 'Tìm và chọn khách hàng'}
            onPress={() => {
              hapticSelection();
              setSearchOpen((prev) => !prev);
              setSearchError('');
            }}
          >
            <Ionicons
              name={searchOpen ? 'chevron-up' : 'search-outline'}
              size={15}
              color={COLORS.peacockDark}
              accessible={false}
            />
            <Text style={styles.toggleSearchText}>
              {searchOpen ? 'Đóng' : hasValidId ? 'Đổi' : 'Tìm khách'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {locked && lockedReason ? (
        <Text style={styles.helperText}>{lockedReason}</Text>
      ) : null}

      {!locked && searchOpen && (
        <View style={styles.searchPanel}>
          <View style={styles.searchRow}>
            <TextInput
              style={styles.searchInput}
              accessibilityLabel="Tìm khách hàng theo họ tên hoặc số điện thoại"
              placeholder="Nhập tên hoặc SĐT (VD: 0909…)"
              placeholderTextColor={COLORS.placeholder}
              value={searchQuery}
              onChangeText={(value) => {
                setSearchQuery(value);
                setSearchError('');
              }}
              editable={!disabled && !searching}
              returnKeyType="search"
              onSubmitEditing={() => void handleSearch()}
            />
            <TouchableOpacity
              style={[styles.searchBtn, (disabled || searching) && styles.btnDisabled]}
              disabled={disabled || searching}
              accessibilityRole="button"
              accessibilityLabel="Thực hiện tìm khách hàng"
              onPress={() => void handleSearch()}
            >
              {searching ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <Text style={styles.searchBtnText}>Tìm</Text>
              )}
            </TouchableOpacity>
          </View>

          {searchError !== '' && (
            <Text style={styles.errorText} accessibilityLiveRegion="polite">
              {searchError}
            </Text>
          )}

          {hasSearched && !searching && !searchError && results.length === 0 && (
            <Text style={styles.helperText}>
              {`Không tìm thấy khách hàng khớp từ khóa “${searchQuery.trim()}”. Thử nhập SĐT chính xác hoặc chọn nhập mã thủ công bên dưới.`}
            </Text>
          )}

          {results.map((item) => {
            const isSelected = item.customerId === customerId;
            return (
              <TouchableOpacity
                key={item.customerId}
                style={[styles.resultRow, isSelected && styles.resultRowActive]}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  hapticSelection();
                  onChangeCustomer({
                    customerId: item.customerId,
                    fullName: item.fullName,
                    phone: item.phone ?? null,
                  });
                  setSearchOpen(false);
                }}
              >
                <View style={styles.resultCopy}>
                  <Text style={styles.resultName} numberOfLines={1}>
                    {item.fullName}
                  </Text>
                  <Text style={styles.resultMeta} numberOfLines={1}>
                    {[item.phone, item.email].filter(Boolean).join(' · ') || `Mã …${item.customerId.slice(-8)}`}
                  </Text>
                </View>
                <Ionicons
                  name={isSelected ? 'checkmark-circle' : 'chevron-forward'}
                  size={18}
                  color={isSelected ? COLORS.peacock : COLORS.muted}
                  accessible={false}
                />
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            style={styles.manualToggle}
            disabled={disabled}
            accessibilityRole="button"
            onPress={() => {
              hapticSelection();
              setManualOpen((prev) => !prev);
            }}
          >
            <Text style={styles.manualToggleText}>
              {manualOpen ? 'Ẩn ô nhập mã thủ công' : 'Không tìm thấy? Nhập mã hồ sơ thủ công'}
            </Text>
          </TouchableOpacity>

          {manualOpen && (
            <TextInput
              style={styles.manualInput}
              accessibilityLabel="Mã UUID khách hàng thủ công"
              placeholder="Dán mã hồ sơ khách hàng (UUID)"
              placeholderTextColor={COLORS.placeholder}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={36}
              editable={!disabled}
              value={customerId}
              onChangeText={(value) =>
                onChangeCustomer({ customerId: value, fullName: null, phone: null })
              }
            />
          )}
        </View>
      )}
    </View>
  );
}

const createStyles = (COLORS: ThemedColors) => StyleSheet.create({
  wrap: { marginTop: SPACING.sm },
  fieldLabel: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    color: COLORS.ink,
    marginBottom: 6,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 54,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.surfaceSubtle,
  },
  summaryCardSelected: {
    backgroundColor: COLORS.seaGlassSoft,
    borderColor: COLORS.seaGlassBorder,
  },
  summaryCardLocked: {
    opacity: 0.92,
  },
  summaryIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryBody: { flex: 1, minWidth: 0, gap: 2 },
  summaryName: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.ink,
  },
  summaryMeta: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.muted,
    fontVariant: ['tabular-nums'],
  },
  toggleSearchBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.seaGlass,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  toggleSearchText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.peacockDark,
  },
  helperText: {
    marginTop: 5,
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.muted,
  },
  searchPanel: {
    marginTop: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.surface,
    gap: SPACING.sm,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSubtle,
    paddingHorizontal: SPACING.md,
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: COLORS.ink,
  },
  searchBtn: {
    minHeight: 44,
    minWidth: 64,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.peacock,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.6 },
  searchBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    color: COLORS.white,
  },
  errorText: {
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.error,
  },
  resultRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.surfaceSubtle,
  },
  resultRowActive: {
    borderColor: COLORS.seaGlass,
    backgroundColor: COLORS.seaGlassSoft,
  },
  resultCopy: { flex: 1, minWidth: 0, gap: 2 },
  resultName: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.ink,
  },
  resultMeta: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.muted,
    fontVariant: ['tabular-nums'],
  },
  manualToggle: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  manualToggleText: {
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
    color: COLORS.peacockDark,
  },
  manualInput: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSubtle,
    paddingHorizontal: SPACING.md,
    fontFamily: FONTS.medium,
    fontSize: 13.5,
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
  },
});
