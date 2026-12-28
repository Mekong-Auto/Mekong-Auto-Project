// src/components/SalesPresentationModal.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { COLORS, FONTS, MOTION, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import { hapticSelection } from '../utils/haptics';
import { calculateInstallmentEstimate } from '../utils/staffQuickActions';
import { VehicleThumbnail } from './VehicleThumbnail';

export interface SalesPresentationModalProps {
  visible: boolean;
  customerName?: string | null;
  modelName: string;
  variantName: string;
  colorName?: string | null;
  imageUrl?: string | null;
  basePrice: number;
  discountAmount: number;
  registrationFee: number;
  insuranceFee: number;
  totalRollingPrice: number;
  isDemoEstimate?: boolean;
  onClose: () => void;
}

const DOWN_OPTIONS = [20, 30, 50] as const;
const YEAR_OPTIONS = [3, 5, 7] as const;
const fmtVnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;

/**
 * #8 Customer Presentation Mode + Live Reference Installment Calculator.
 * Clean, distraction-free Showroom view so Sales Staff can tilt their phone
 * toward the customer to compare rolling price & monthly financing instantly.
 */
export function SalesPresentationModal({
  visible,
  customerName,
  modelName,
  variantName,
  colorName,
  imageUrl,
  basePrice,
  discountAmount,
  registrationFee,
  insuranceFee,
  totalRollingPrice,
  isDemoEstimate = false,
  onClose,
}: SalesPresentationModalProps) {
  const theme = useRoleTheme();
  const [downPercent, setDownPercent] = useState<number>(30);
  const [years, setYears] = useState<number>(5);

  const installment = useMemo(
    () => calculateInstallmentEstimate(totalRollingPrice, downPercent, years, 0.085),
    [downPercent, totalRollingPrice, years],
  );

  const netCarPrice = Math.max(0, basePrice - discountAmount);
  const sumBar = Math.max(1, netCarPrice + registrationFee + insuranceFee);
  const carPct = Math.round((netCarPrice / sumBar) * 100);
  const regPct = Math.round((registrationFee / sumBar) * 100);
  const insPct = Math.max(0, 100 - carPct - regPct);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: theme.canvas }]} accessibilityViewIsModal>
        <View style={[styles.topBar, { backgroundColor: theme.surface, borderBottomColor: theme.line }]}>
          <View style={styles.topCopy}>
            <Text style={[styles.topEyebrow, { color: theme.interactiveAccent }]}>
              BẢNG CHÀO GIÁ KHÁCH HÀNG · MEKONG AUTO 3S
            </Text>
            <Text style={[styles.topTitle, { color: theme.ink }]} numberOfLines={1}>
              {customerName ? `Kính gửi: ${customerName}` : 'Ước tính lăn bánh & Trả góp'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng bản trình chiếu khách hàng"
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: theme.mist, borderColor: theme.line }]}
          >
            <Ionicons name="close" size={20} color={theme.ink} accessible={false} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Vehicle Plinth Card */}
          <View style={[styles.card, SHADOWS.card, { backgroundColor: theme.surface, borderColor: theme.glassBorder }]}>
            <View style={[styles.vehicleStage, { backgroundColor: theme.stage }]}>
              <Text style={[styles.modelTitle, { color: theme.ink }]}>{modelName}</Text>
              <Text style={[styles.variantSub, { color: theme.muted }]}>
                {[variantName, colorName].filter(Boolean).join(' · ')}
              </Text>
              <VehicleThumbnail
                imageUrl={imageUrl}
                modelName={`${modelName} ${variantName}`}
                color={colorName ?? undefined}
                style={styles.vehicleImg}
              />
            </View>

            {/* Hero Rolling Total Banner */}
            <View style={[styles.heroPriceBanner, { backgroundColor: theme.badgeBg }]}>
              <Svg
                pointerEvents="none"
                width="100%"
                height="100%"
                viewBox="0 0 340 104"
                preserveAspectRatio="none"
                style={StyleSheet.absoluteFill}
              >
                <Defs>
                  <LinearGradient id="salesPresGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop offset="0%" stopColor={theme.badgeBgEnd} />
                    <Stop offset="100%" stopColor={theme.badgeBg} />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="340" height="104" fill="url(#salesPresGrad)" />
              </Svg>
              <View style={styles.heroPriceContent}>
                <Text style={styles.heroLabel}>
                  {isDemoEstimate ? 'TỔNG LĂN BÁNH ƯỚC TÍNH' : 'TỔNG TIỀN BÁO GIÁ DỰ KIẾN'}
                </Text>
                <Text style={styles.heroAmount} maxFontSizeMultiplier={1.15}>
                  {fmtVnd(totalRollingPrice)}
                </Text>
                {discountAmount > 0 && (
                  <View style={styles.discountSavedPill}>
                    <Ionicons name="pricetag-outline" size={13} color={COLORS.white} accessible={false} />
                    <Text style={styles.discountSavedText}>
                      Đã áp dụng ưu đãi {fmtVnd(discountAmount)}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Cost Proportion Breakdown */}
            <View style={styles.breakdownBox}>
              <View style={[styles.ratioTrack, { backgroundColor: theme.mist2 }]}>
                {carPct > 0 && <View style={[styles.ratioSeg, { flex: carPct, backgroundColor: theme.interactiveAccent }]} />}
                {regPct > 0 && <View style={[styles.ratioSeg, { flex: regPct, backgroundColor: theme.accent }]} />}
                {insPct > 0 && <View style={[styles.ratioSeg, { flex: insPct, backgroundColor: theme.success }]} />}
              </View>

              <View style={styles.breakdownRows}>
                <View style={styles.breakdownRow}>
                  <View style={styles.breakdownLeft}>
                    <View style={[styles.dot, { backgroundColor: theme.interactiveAccent }]} />
                    <Text style={[styles.rowLabel, { color: theme.muted }]}>Giá xe sau ưu đãi</Text>
                  </View>
                  <Text style={[styles.rowVal, { color: theme.ink }]}>{fmtVnd(netCarPrice)}</Text>
                </View>
                <View style={styles.breakdownRow}>
                  <View style={styles.breakdownLeft}>
                    <View style={[styles.dot, { backgroundColor: theme.accent }]} />
                    <Text style={[styles.rowLabel, { color: theme.muted }]}>Phí trước bạ &amp; đăng ký</Text>
                  </View>
                  <Text style={[styles.rowVal, { color: theme.ink }]}>{fmtVnd(registrationFee)}</Text>
                </View>
                <View style={styles.breakdownRow}>
                  <View style={styles.breakdownLeft}>
                    <View style={[styles.dot, { backgroundColor: theme.success }]} />
                    <Text style={[styles.rowLabel, { color: theme.muted }]}>Bảo hiểm vật chất dự tính</Text>
                  </View>
                  <Text style={[styles.rowVal, { color: theme.ink }]}>{fmtVnd(insuranceFee)}</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Interactive Installment Calculator */}
          <View style={[styles.card, SHADOWS.card, { backgroundColor: theme.surface, borderColor: theme.glassBorder, padding: SPACING.lg, gap: SPACING.md }]}>
            <View style={styles.calcHeader}>
              <View style={[styles.calcIcon, { backgroundColor: theme.soft }]}>
                <Ionicons name="calculator-outline" size={18} color={theme.primaryDark} accessible={false} />
              </View>
              <View style={styles.topCopy}>
                <Text style={[styles.calcTitle, { color: theme.ink }]}>Ước tính trả góp tham khảo</Text>
                <Text style={[styles.calcSub, { color: theme.muted }]}>Lãi suất tham khảo 8,5%/năm · Dư nợ giảm dần cố định</Text>
              </View>
            </View>

            <View style={styles.selectorRow}>
              <View style={styles.selectorCol}>
                <Text style={[styles.selectorLabel, { color: theme.muted }]}>Mức trả trước</Text>
                <View style={styles.pillRow}>
                  {DOWN_OPTIONS.map((pct) => {
                    const active = downPercent === pct;
                    return (
                      <TouchableOpacity
                        key={pct}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          hapticSelection();
                          setDownPercent(pct);
                        }}
                        style={[
                          styles.optionPill,
                          { backgroundColor: theme.mist, borderColor: theme.line },
                          active && { backgroundColor: theme.primary, borderColor: theme.primary },
                        ]}
                      >
                        <Text
                          style={[
                            styles.optionPillText,
                            { color: theme.muted },
                            active && { color: COLORS.white },
                          ]}
                        >
                          {pct}%
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.selectorCol}>
                <Text style={[styles.selectorLabel, { color: theme.muted }]}>Kỳ hạn vay</Text>
                <View style={styles.pillRow}>
                  {YEAR_OPTIONS.map((yr) => {
                    const active = years === yr;
                    return (
                      <TouchableOpacity
                        key={yr}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          hapticSelection();
                          setYears(yr);
                        }}
                        style={[
                          styles.optionPill,
                          { backgroundColor: theme.mist, borderColor: theme.line },
                          active && { backgroundColor: theme.primary, borderColor: theme.primary },
                        ]}
                      >
                        <Text
                          style={[
                            styles.optionPillText,
                            { color: theme.muted },
                            active && { color: COLORS.white },
                          ]}
                        >
                          {yr} năm
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>

            <View style={styles.resultGrid}>
              <View style={[styles.resultBox, { backgroundColor: theme.mist, borderColor: theme.line }]}>
                <Text style={[styles.resultLabel, { color: theme.muted }]}>Cần chuẩn bị ban đầu</Text>
                <Text style={[styles.resultValue, { color: theme.ink }]} maxFontSizeMultiplier={1.15}>
                  {fmtVnd(installment.downPayment)}
                </Text>
                <Text style={[styles.resultHint, { color: theme.muted }]}>
                  Vay dự kiến: {fmtVnd(installment.loanAmount)}
                </Text>
              </View>
              <View style={[styles.resultBox, { backgroundColor: theme.soft, borderColor: theme.border }]}>
                <Text style={[styles.resultLabel, { color: theme.primaryDark }]}>Góp dự kiến / tháng</Text>
                <Text style={[styles.resultValueHighlight, { color: theme.interactiveAccent }]} maxFontSizeMultiplier={1.15}>
                  {fmtVnd(installment.monthlyPayment)}
                </Text>
                <Text style={[styles.resultHint, { color: theme.primaryDark }]}>
                  Trong {years * 12} tháng
                </Text>
              </View>
            </View>

            <Text style={[styles.disclaimer, { color: theme.muted }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
              * Số liệu trả góp chỉ mang tính tham khảo nhanh tại showroom; lãi suất và phí thực tế áp dụng theo hồ sơ ngân hàng tại thời điểm ký hợp đồng.
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
  },
  topCopy: {
    flex: 1,
    minWidth: 0,
  },
  topEyebrow: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 0.6,
  },
  topTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 17,
    marginTop: 2,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  vehicleStage: {
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.md,
  },
  modelTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 22,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  variantSub: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    marginTop: 2,
    textAlign: 'center',
  },
  vehicleImg: {
    width: '100%',
    aspectRatio: 2.35,
    minHeight: 120,
    maxHeight: 170,
    marginTop: SPACING.sm,
  },
  heroPriceBanner: {
    overflow: 'hidden',
  },
  heroPriceContent: {
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    gap: 4,
  },
  heroLabel: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 0.8,
    color: 'rgba(255, 255, 255, 0.85)',
  },
  heroAmount: {
    fontFamily: FONTS.extraBold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
    color: COLORS.white,
  },
  discountSavedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  discountSavedText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.white,
    fontVariant: ['tabular-nums'],
  },
  breakdownBox: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  ratioTrack: {
    height: 10,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 2,
  },
  ratioSeg: {
    height: '100%',
  },
  breakdownRows: {
    gap: 8,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  breakdownLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
  },
  rowLabel: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  rowVal: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    fontVariant: ['tabular-nums'],
  },
  calcHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  calcIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calcTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 15.5,
  },
  calcSub: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    marginTop: 1,
  },
  selectorRow: {
    gap: SPACING.sm,
  },
  selectorCol: {
    gap: 6,
  },
  selectorLabel: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
  },
  optionPill: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionPillText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  resultGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  resultBox: {
    flex: 1,
    minWidth: 140,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 3,
  },
  resultLabel: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  resultValue: {
    fontFamily: FONTS.extraBold,
    fontSize: 17,
    fontVariant: ['tabular-nums'],
  },
  resultValueHighlight: {
    fontFamily: FONTS.extraBold,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  resultHint: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  disclaimer: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
  },
});
