// src/app/advisor/dashboard.tsx
import React, { useCallback, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  Modal,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Href, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';

import { CustomerVehicle, RecallAlert } from '../../types/database';
import { workshopService } from '../../services/workshopService';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../theme/tokens';
import { useLuxuryModal } from '../../components/LuxuryModal';
import { useRefresh } from '../../hooks/useRefresh';
import { ImageViewer } from '../../components/ImageViewer';

const FUEL_LEVELS = ['1/4', '1/2', '3/4', 'Đầy bình'];
const MILESTONES = [5000, 10000, 20000, 40000];

export default function ServiceAdvisorIntakeScreen() {
  const router = useRouter();
  const { showModal } = useLuxuryModal();
  const [permission, requestPermission] = useCameraPermissions();

  // State tra cứu VIN & Camera
  const [vinInput, setVinInput] = useState('VN1MEKONG20260001');
  const [isScanning, setIsScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [vehicle, setVehicle] = useState<CustomerVehicle | null>(null);
  const [recallAlert, setRecallAlert] = useState<RecallAlert | null>(null);

  // State Form Tiếp nhận (Bảng job_cards)
  const [intakeOdometer, setIntakeOdometer] = useState('');
  const [selectedMilestone, setSelectedMilestone] = useState<number>(10000);
  const [fuelLevel, setFuelLevel] = useState('1/2');
  const [initialSymptoms, setInitialSymptoms] = useState('');
  const [intakeImages, setIntakeImages] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // State xem ảnh phóng to toàn màn hình (ImageViewer)
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);

  // Xử lý tra cứu số VIN và kiểm tra triệu hồi
  const handleLookupVin = useCallback(
    async (vinToSearch?: string) => {
      const targetVin = (vinToSearch ?? vinInput).trim().toUpperCase();
      if (targetVin.length < 5) {
        showModal({
          type: 'error',
          title: 'Mã VIN chưa hợp lệ',
          message: 'Vui lòng nhập hoặc quét mã số khung (VIN) hợp lệ trước khi tra cứu!',
        });
        return;
      }

      setLoading(true);
      try {
        const [vehicleData, recallData] = await Promise.all([
          workshopService.getVehicleByVin(targetVin),
          workshopService.checkRecallByVin(targetVin),
        ]);

        setVehicle(vehicleData);
        setRecallAlert(recallData);
        setIntakeOdometer(String(vehicleData.current_mileage + 150));

        if (recallData && !recallData.is_serviced) {
          setInitialSymptoms(
            `[TRIỆU HỒI ${recallData.campaign_code}] ${recallData.title}. Kiểm tra bảo dưỡng định kỳ.`
          );
        } else {
          setInitialSymptoms('Bảo dưỡng định kỳ theo mốc km, kiểm tra tổng quát.');
        }
      } catch (err: unknown) {
        setVehicle(null);
        setRecallAlert(null);
        const errorMessage =
          err instanceof Error
            ? err.message
            : 'Lỗi khi tra cứu hồ sơ VIN trong hệ thống.';
        showModal({
          type: 'error',
          title: 'Không tìm thấy hồ sơ VIN',
          message: errorMessage,
        });
      } finally {
        setLoading(false);
      }
    },
    [vinInput, showModal]
  );

  // Hook Pull-to-Refresh (~800ms)
  const { refreshing, onRefresh } = useRefresh(async () => {
    if (vinInput.trim().length >= 5) {
      await handleLookupVin(vinInput);
    }
  });

  // Mở Camera quét Barcode / QR số VIN
  const handleOpenScanner = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        showModal({
          type: 'error',
          title: 'Cần cấp quyền Camera',
          message: 'Vui lòng cấp quyền Camera để quét mã vạch số VIN trên khung xe.',
        });
        return;
      }
    }
    setIsScanning(true);
  };

  // Chụp ảnh hiện trạng xe bằng Camera
  const handleTakePhoto = async () => {
    const camPerm = await ImagePicker.requestCameraPermissionsAsync();
    if (!camPerm.granted) {
      showModal({
        type: 'error',
        title: 'Cần cấp quyền Camera',
        message: 'Vui lòng cấp quyền Camera để chụp ảnh hiện trạng thân vỏ xe.',
      });
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.7,
      allowsEditing: true,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setIntakeImages((prev) => [...prev, result.assets[0].uri]);
    }
  };

  // Chọn ảnh hiện trạng xe từ Thư viện
  const handlePickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      allowsMultipleSelection: true,
    });
    if (!result.canceled && result.assets.length > 0) {
      const uris = result.assets.map((a) => a.uri);
      setIntakeImages((prev) => [...prev, ...uris]);
    }
  };

  const handleRemoveImage = (index: number) => {
    setIntakeImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleOpenImageViewer = (index: number) => {
    setViewerIndex(index);
    setViewerVisible(true);
  };

  // Gửi phiếu tiếp nhận xe lên Backend (POST /api/v1/services/reception)
  const handleSubmitIntake = async () => {
    if (!vehicle) {
      showModal({
        type: 'error',
        title: 'Thiếu thông tin phương tiện',
        message: 'Vui lòng tra cứu hoặc quét mã VIN trước khi lập Lệnh sửa chữa!',
      });
      return;
    }
    const odoNumber = Number(intakeOdometer);
    if (!intakeOdometer || isNaN(odoNumber) || odoNumber < vehicle.current_mileage) {
      showModal({
        type: 'error',
        title: 'Số ODO không hợp lệ',
        message: `Số km thực tế vào xưởng phải lớn hơn hoặc bằng mốc gần nhất trong lịch sử (${vehicle.current_mileage.toLocaleString('vi-VN')} km).`,
      });
      return;
    }
    if (!initialSymptoms.trim()) {
      showModal({
        type: 'error',
        title: 'Thiếu yêu cầu khách hàng',
        message: 'Vui lòng nhập yêu cầu bảo dưỡng hoặc triệu chứng khách hàng mô tả!',
      });
      return;
    }

    setSubmitting(true);
    try {
      const response = await workshopService.createReception({
        vin: vehicle.vin,
        customer_id: vehicle.customer_id,
        intake_odometer: odoNumber,
        fuel_level: fuelLevel,
        intake_images: intakeImages,
        initial_symptoms: initialSymptoms,
        status: 'INTAKE',
      });

      showModal({
        type: 'success',
        title: 'Tiếp nhận thành công',
        message:
          'Lệnh sửa chữa (Job Card) đã được khởi tạo và điều phối xuống khoang kỹ thuật.',
        receipt: {
          code: response.job_card_number,
          badgeText: 'INTAKE • BAY-03',
          primaryLabel: 'Biển số & Chủ sở hữu',
          primaryValue: `${vehicle.license_plate} • ${vehicle.customer_name}`,
          rows: [
            { label: 'Số khung (VIN)', value: vehicle.vin },
            { label: 'Mẫu xe', value: vehicle.model },
            {
              label: 'Số ODO vào xưởng',
              value: `${odoNumber.toLocaleString('vi-VN')} km`,
            },
            {
              label: 'Mốc bảo dưỡng / Nhiên liệu',
              value: `${selectedMilestone / 1000}k km • Bình ${fuelLevel}`,
            },
            {
              label: 'Ảnh hiện trạng đính kèm',
              value: `${intakeImages.length} ảnh`,
              highlight: true,
            },
          ],
        },
        actions: [
          {
            label: 'Tiếp nhận xe mới',
            variant: 'primary',
            onPress: () => {
              setVehicle(null);
              setRecallAlert(null);
              setIntakeImages([]);
              setInitialSymptoms('');
            },
          },
        ],
      });
    } catch {
      showModal({
        type: 'error',
        title: 'Lỗi khởi tạo Job Card',
        message: 'Không thể tạo lệnh sửa chữa lúc này. Vui lòng thử lại.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmLogout = () => {
    showModal({
      type: 'confirm',
      title: 'Đăng xuất ca làm việc?',
      message: 'Bạn có chắc chắn muốn thoát khỏi phiên làm việc của Cố vấn dịch vụ?',
      actions: [
        { label: 'Ở lại', variant: 'secondary' },
        {
          label: 'Đăng xuất',
          variant: 'danger',
          onPress: () => router.replace('/' as Href),
        },
      ],
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.brandText}>MekongAuto <Text style={styles.brandAccent}>3S</Text></Text>
          <Text style={styles.roleBadge}>SERVICE ADVISOR • TIẾP NHẬN XƯỞNG</Text>
        </View>
        <TouchableOpacity style={styles.logoutBtn} onPress={handleConfirmLogout}>
          <Ionicons name="log-out-outline" size={15} color={COLORS.text} />
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[COLORS.brand600, COLORS.ink]}
            tintColor={COLORS.brand600}
            title="Đang đồng bộ dữ liệu hồ sơ VIN..."
            titleColor={COLORS.muted}
          />
        }
      >
        {/* KHU VỰC 1: QUÉT & TRA CỨU MÃ VIN */}
        <View style={[styles.heroCard, SHADOWS.card]}>
          <Text style={styles.eyebrow}>BƯỚC 1 · ĐỊNH DANH PHƯƠNG TIỆN</Text>
          <Text style={styles.sectionTitle}>Định danh phương tiện (VIN 17 ký tự)</Text>

          <View style={styles.vinRow}>
            <View style={styles.vinInputWrap}>
              <Ionicons name="keypad-outline" size={16} color={COLORS.muted} />
              <TextInput
                style={styles.vinInput}
                placeholder="Nhập hoặc quét mã VIN..."
                placeholderTextColor={COLORS.placeholder}
                value={vinInput}
                onChangeText={setVinInput}
                autoCapitalize="characters"
                maxLength={17}
              />
            </View>
            <TouchableOpacity style={styles.scanBtn} onPress={handleOpenScanner}>
              <Ionicons name="scan-outline" size={16} color={COLORS.white} />
              <Text style={styles.scanBtnText}>Quét</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.quickVinRow}>
            <Text style={styles.quickLabel}>Test nhanh:</Text>
            <TouchableOpacity
              style={styles.chip}
              onPress={() => {
                setVinInput('VN1MEKONG20260001');
                handleLookupVin('VN1MEKONG20260001');
              }}
            >
              <Text style={styles.chipText}>VIN Có Triệu Hồi</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.chip}
              onPress={() => {
                setVinInput('VN1MEKONG20260002');
                handleLookupVin('VN1MEKONG20260002');
              }}
            >
              <Text style={styles.chipText}>VIN Thường</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.lookupBtn}
            onPress={() => handleLookupVin()}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <>
                <Ionicons name="search" size={16} color={COLORS.white} />
                <Text style={styles.lookupBtnText}>Kiểm tra Hồ sơ VIN & Triệu hồi</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* CẢNH BÁO TRIỆU HỒI */}
        {recallAlert && !recallAlert.is_serviced && (
          <View style={styles.recallBanner}>
            <View style={styles.recallHeaderRow}>
              <Ionicons name="warning" size={16} color={COLORS.warning} />
              <Text style={styles.recallTitle}>
                CẢNH BÁO TRIỆU HỒI HÃNG ({recallAlert.campaign_code})
              </Text>
            </View>
            <Text style={styles.recallName}>{recallAlert.title}</Text>
            <Text style={styles.recallDesc}>{recallAlert.description}</Text>
            <View style={styles.recallAutoTagWrap}>
              <Ionicons name="checkmark-circle" size={13} color={COLORS.success} />
              <Text style={styles.recallAutoTag}>
                Đã tự động đính kèm hạng mục triệu hồi vào phiếu tiếp nhận
              </Text>
            </View>
          </View>
        )}

        {/* KHU VỰC 2: THÔNG TIN HỒ SƠ XE */}
        {vehicle && (
          <View style={[styles.card, SHADOWS.card]}>
            <Text style={styles.eyebrow}>BƯỚC 2 · HỒ SƠ XE</Text>
            <Text style={styles.sectionTitle}>Hồ sơ xe & Chủ sở hữu</Text>
            <View style={styles.infoGrid}>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Biển số xe</Text>
                <Text style={styles.infoValueHighlight}>{vehicle.license_plate}</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>ODO gần nhất</Text>
                <Text style={styles.infoValue}>
                  {vehicle.current_mileage.toLocaleString('vi-VN')} km
                </Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Khách hàng</Text>
                <Text style={styles.infoValue}>{vehicle.customer_name}</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Điện thoại</Text>
                <Text style={styles.infoValue}>{vehicle.customer_phone}</Text>
              </View>
            </View>
            <Text style={styles.modelSubText}>
              Mẫu xe: {vehicle.model} ({vehicle.production_year})
            </Text>
          </View>
        )}

        {/* KHU VỰC 3: CHECKLIST TIẾP NHẬN & CHỤP ẢNH HIỆN TRẠNG */}
        {vehicle && (
          <View style={[styles.card, SHADOWS.card]}>
            <Text style={styles.eyebrow}>BƯỚC 3 · LẬP JOB CARD</Text>
            <Text style={styles.sectionTitle}>Checklist Tiếp nhận & Lập Job Card</Text>

            <Text style={styles.fieldLabel}>Số ODO thực tế lúc vào xưởng (km) *</Text>
            <TextInput
              style={styles.inputBox}
              keyboardType="numeric"
              value={intakeOdometer}
              onChangeText={setIntakeOdometer}
              placeholder="VD: 10000"
              placeholderTextColor={COLORS.placeholder}
            />

            <Text style={styles.fieldLabel}>Đề xuất mốc bảo dưỡng định kỳ</Text>
            <View style={styles.optionRow}>
              {MILESTONES.map((km) => (
                <TouchableOpacity
                  key={km}
                  style={[
                    styles.optionPill,
                    selectedMilestone === km && styles.optionPillActive,
                  ]}
                  onPress={() => setSelectedMilestone(km)}
                >
                  <Text
                    style={[
                      styles.optionPillText,
                      selectedMilestone === km && styles.optionPillTextActive,
                    ]}
                  >
                    {km / 1000}k km
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Mức nhiên liệu hiện tại (fuel_level) *</Text>
            <View style={styles.optionRow}>
              {FUEL_LEVELS.map((level) => (
                <TouchableOpacity
                  key={level}
                  style={[styles.optionPill, fuelLevel === level && styles.optionPillActive]}
                  onPress={() => setFuelLevel(level)}
                >
                  <Text
                    style={[
                      styles.optionPillText,
                      fuelLevel === level && styles.optionPillTextActive,
                    ]}
                  >
                    {level}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>
              Hình ảnh hiện trạng xe / vết trầy xước (intake_images)
            </Text>
            <View style={styles.photoActionRow}>
              <TouchableOpacity style={styles.photoBtn} onPress={handleTakePhoto}>
                <Ionicons name="camera-outline" size={15} color={COLORS.white} />
                <Text style={styles.photoBtnText}>Chụp ảnh mới</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.photoBtnOutline} onPress={handlePickImage}>
                <Ionicons name="images-outline" size={15} color={COLORS.text} />
                <Text style={styles.photoBtnOutlineText}>Chọn từ thư viện</Text>
              </TouchableOpacity>
            </View>

            {intakeImages.length > 0 && (
              <>
                <Text style={styles.zoomHint}>
                  🔍 Chạm vào ảnh bất kỳ để mở toàn màn hình & phóng to kiểm tra vết xước:
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.imageScroll}
                >
                  {intakeImages.map((uri, idx) => (
                    <View key={`${uri}-${idx}`} style={styles.thumbWrapper}>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => handleOpenImageViewer(idx)}
                      >
                        <Image source={{ uri }} style={styles.thumbImage} />
                        <View style={styles.zoomBadge}>
                          <Text style={styles.zoomBadgeText}>🔍 Phóng to</Text>
                        </View>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.removeImgBtn}
                        onPress={() => handleRemoveImage(idx)}
                      >
                        <Text style={styles.removeImgText}>✕</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </>
            )}

            <Text style={styles.fieldLabel}>
              Yêu cầu khách hàng / Triệu chứng ban đầu *
            </Text>
            <TextInput
              style={[styles.inputBox, styles.textArea]}
              multiline
              numberOfLines={3}
              value={initialSymptoms}
              onChangeText={setInitialSymptoms}
              placeholder="Ghi nhận vết xước, tiếng kêu lạ hoặc yêu cầu bảo dưỡng..."
              placeholderTextColor={COLORS.placeholder}
            />

            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleSubmitIntake}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Text style={styles.submitBtnText}>Lập Lệnh Sửa Chữa (Job Card)</Text>
                  <Ionicons name="arrow-forward" size={16} color={COLORS.white} />
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* TRÌNH XEM ẢNH PHÓNG TO TOÀN MÀN HÌNH */}
      <ImageViewer
        visible={viewerVisible}
        images={intakeImages}
        initialIndex={viewerIndex}
        title={`Ảnh hiện trạng xe ${vehicle?.license_plate ?? ''}`}
        onClose={() => setViewerVisible(false)}
      />

      {/* MODAL CAMERA QUÉT BARCODE / QR SỐ VIN */}
      <Modal visible={isScanning} animationType="slide">
        <SafeAreaView style={styles.scannerContainer}>
          <View style={styles.scannerHeader}>
            <Text style={styles.scannerTitle}>Đưa mã vạch / QR số VIN vào khung</Text>
            <TouchableOpacity onPress={() => setIsScanning(false)}>
              <Text style={styles.closeScannerText}>Đóng ✕</Text>
            </TouchableOpacity>
          </View>
          <CameraView
            style={styles.cameraPreview}
            onBarcodeScanned={({ data }) => {
              if (data) {
                setIsScanning(false);
                setVinInput(data.toUpperCase());
                handleLookupVin(data);
              }
            }}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.xl,
    paddingVertical: 14,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  brandText: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: COLORS.text,
  },
  brandAccent: { color: COLORS.brand600 },
  roleBadge: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: COLORS.brand600,
    marginTop: 3,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  logoutText: { fontFamily: FONTS.semibold, fontSize: 12, fontWeight: '700', color: COLORS.text },

  scrollContent: { padding: SPACING.lg, paddingBottom: 40 },

  // Thẻ hero tra cứu VIN (phong cách portal: nền mist + ô nhập trắng dạng pill)
  heroCard: {
    backgroundColor: COLORS.mist,
    borderRadius: RADIUS.card,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.card,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  eyebrow: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
    color: COLORS.muted,
    marginBottom: 6,
  },
  sectionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: COLORS.text,
    marginBottom: SPACING.md,
  },

  vinRow: { flexDirection: 'row', gap: 10 },
  vinInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 50,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
  },
  vinInput: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: COLORS.text,
  },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 16,
    borderRadius: RADIUS.pill,
  },
  scanBtnText: { fontFamily: FONTS.semibold, color: COLORS.white, fontWeight: '700', fontSize: 13 },

  quickVinRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  quickLabel: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.muted },
  chip: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  chipText: { fontFamily: FONTS.semibold, fontSize: 12, color: COLORS.text, fontWeight: '700' },

  lookupBtn: {
    marginTop: 16,
    height: 52,
    backgroundColor: COLORS.brand600,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  lookupBtnText: { fontFamily: FONTS.semibold, color: COLORS.white, fontSize: 14, fontWeight: '700' },

  // Cảnh báo triệu hồi (phong cách portal: amber-50 / amber-200)
  recallBanner: {
    backgroundColor: COLORS.warningSoft,
    borderWidth: 1,
    borderColor: COLORS.warningBg,
    borderRadius: RADIUS.card,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  recallHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  recallTitle: {
    fontFamily: FONTS.bold,
    color: COLORS.warning,
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 0.4,
    flexShrink: 1,
  },
  recallName: {
    fontFamily: FONTS.bold,
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 15,
    marginTop: 6,
  },
  recallDesc: {
    fontFamily: FONTS.regular,
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  recallAutoTagWrap: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 },
  recallAutoTag: { fontFamily: FONTS.semibold, color: COLORS.success, fontWeight: '700', fontSize: 12 },

  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  infoItem: {
    width: '47.5%',
    backgroundColor: COLORS.mist,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  infoLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: COLORS.muted,
    marginBottom: 4,
  },
  infoValue: { fontFamily: FONTS.semibold, fontSize: 14, fontWeight: '700', color: COLORS.text },
  infoValueHighlight: { fontFamily: FONTS.bold, fontSize: 15, fontWeight: '800', color: COLORS.brand600 },
  modelSubText: {
    marginTop: 12,
    fontFamily: FONTS.regular,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted,
  },

  fieldLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 16,
    marginBottom: 8,
  },
  inputBox: {
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 14,
    height: 50,
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: COLORS.text,
  },
  textArea: { height: 86, paddingTop: 12, textAlignVertical: 'top' },

  optionRow: { flexDirection: 'row', gap: 8 },
  optionPill: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    backgroundColor: COLORS.mist,
  },
  optionPillActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  optionPillText: { fontFamily: FONTS.semibold, fontSize: 13, fontWeight: '600', color: COLORS.muted },
  optionPillTextActive: { color: COLORS.white, fontWeight: '700' },

  photoActionRow: { flexDirection: 'row', gap: 10 },
  photoBtn: {
    flex: 1,
    height: 46,
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  photoBtnText: { fontFamily: FONTS.semibold, color: COLORS.white, fontWeight: '700', fontSize: 13 },
  photoBtnOutline: {
    flex: 1,
    height: 46,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  photoBtnOutlineText: { fontFamily: FONTS.semibold, color: COLORS.text, fontWeight: '700', fontSize: 13 },

  zoomHint: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 12,
    fontWeight: '600',
  },
  imageScroll: { marginTop: 10 },
  thumbWrapper: { marginRight: 10, position: 'relative' },
  thumbImage: {
    width: 88,
    height: 88,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  zoomBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: 'rgba(10,12,16,0.68)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  zoomBadgeText: {
    fontFamily: FONTS.semibold,
    color: COLORS.white,
    fontSize: 9,
    fontWeight: '700',
  },
  removeImgBtn: {
    position: 'absolute',
    top: 5,
    right: 5,
    backgroundColor: 'rgba(10,12,16,0.75)',
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeImgText: { color: COLORS.white, fontSize: 11, fontWeight: 'bold' },

  submitBtn: {
    marginTop: 24,
    height: 54,
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  submitBtnText: { fontFamily: FONTS.semibold, color: COLORS.white, fontSize: 15, fontWeight: '700' },

  scannerContainer: { flex: 1, backgroundColor: '#000' },
  scannerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    backgroundColor: COLORS.ink,
  },
  scannerTitle: { fontFamily: FONTS.semibold, color: COLORS.white, fontWeight: '700', fontSize: 14 },
  closeScannerText: { fontFamily: FONTS.semibold, color: COLORS.errorBright, fontWeight: '700', fontSize: 14 },
  cameraPreview: { flex: 1 },
});