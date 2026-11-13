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
  ImageSourcePropType,
  ActivityIndicator,
  Modal,
  RefreshControl,
  Linking,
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

const FALLBACK_CAR_IMAGE = require('../../../assets/images/car.png');

type VehicleBodyType = 'PICKUP' | 'SUV' | 'SEDAN';

type ExtendedVehicle = CustomerVehicle & {
  color?: string;
  image_url?: string | null;
  imageUrl?: string | null;
};

const MODEL_CATALOG_URLS: Record<VehicleBodyType, string> = {
  PICKUP:
    'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=800&q=80',
  SUV:
    'https://images.unsplash.com/photo-1568844293986-8d0400bd4745?auto=format&fit=crop&w=800&q=80',
  SEDAN:
    'https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?auto=format&fit=crop&w=800&q=80',
};

const normalizeModelText = (val?: string): string => {
  if (!val) return '';
  return val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
};

const detectVehicleBodyType = (modelText?: string): VehicleBodyType => {
  const norm = normalizeModelText(modelText);
  if (
    norm.includes('pickup') ||
    norm.includes('hilux') ||
    norm.includes('raptor') ||
    norm.includes('ban tai') ||
    norm.includes('4x4')
  ) {
    return 'PICKUP';
  }
  if (
    norm.includes('cross') ||
    norm.includes('suv') ||
    norm.includes('hev') ||
    norm.includes('hybrid')
  ) {
    return 'SUV';
  }
  return 'SEDAN';
};

const getBodyTypeLabelVi = (bodyType: VehicleBodyType): string => {
  switch (bodyType) {
    case 'PICKUP':
      return 'Bán tải 4x4';
    case 'SUV':
      return 'SUV / Crossover';
    default:
      return 'Sedan Hạng D';
  }
};

const resolveVehicleImageSource = (
  vehicle: ExtendedVehicle,
  forceLocalFallback: boolean
): ImageSourcePropType => {
  if (forceLocalFallback) {
    return FALLBACK_CAR_IMAGE;
  }

  // 1. Ưu tiên tuyệt đối ảnh xe thực tế do API Backend trả về (nếu có)
  const remoteUrl = (vehicle.image_url ?? vehicle.imageUrl ?? '').trim();
  if (remoteUrl.length > 0) {
    return { uri: remoteUrl };
  }

  // 2. Tự động chọn đúng kiểu dáng xe theo thông số Model (Pickup / SUV Cross / Sedan)
  const bodyType = detectVehicleBodyType(vehicle.model);
  if (bodyType === 'PICKUP') {
    return { uri: MODEL_CATALOG_URLS.PICKUP };
  }
  if (bodyType === 'SUV') {
    return { uri: MODEL_CATALOG_URLS.SUV };
  }

  // 3. Với dòng Sedan mặc định dùng ảnh tách nền local sắc nét
  return FALLBACK_CAR_IMAGE;
};

const FUEL_LEVELS = [
  { label: '1/4', percent: 25 },
  { label: '1/2', percent: 50 },
  { label: '3/4', percent: 75 },
  { label: 'Đầy bình', percent: 100 },
];
const MILESTONES = [5000, 10000, 20000, 40000];

const BODY_ZONES = [
  { id: 'FRONT', label: 'Cản trước', icon: 'car-outline' as const },
  { id: 'REAR', label: 'Cản sau', icon: 'car-sport-outline' as const },
  { id: 'LEFT', label: 'Sườn trái', icon: 'swap-horizontal-outline' as const },
  { id: 'RIGHT', label: 'Sườn phải', icon: 'swap-horizontal-outline' as const },
  { id: 'WHEEL', label: 'Mâm & Lốp', icon: 'disc-outline' as const },
];

export default function ServiceAdvisorIntakeScreen() {
  const router = useRouter();
  const { showModal } = useLuxuryModal();
  const [permission, requestPermission] = useCameraPermissions();

  // State tra cứu VIN & Camera
  const [vinInput, setVinInput] = useState('VN1MEKONG20260001');
  const [isScanning, setIsScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [vehicle, setVehicle] = useState<ExtendedVehicle | null>(null);
  const [recallAlert, setRecallAlert] = useState<RecallAlert | null>(null);
  const [imgFallback, setImgFallback] = useState(false);

  // State Form Tiếp nhận (Bảng job_cards)
  const [intakeOdometer, setIntakeOdometer] = useState('');
  const [selectedMilestone, setSelectedMilestone] = useState<number>(10000);
  const [fuelLevel, setFuelLevel] = useState('1/2');
  const [selectedZones, setSelectedZones] = useState<string[]>(['Cản trước']);
  const [initialSymptoms, setInitialSymptoms] = useState('');
  const [intakeImages, setIntakeImages] = useState<string[]>([]);
  const [imageZoneLabels, setImageZoneLabels] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // State xem ảnh phóng to toàn màn hình (ImageViewer)
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);

  const currentFuelPercent =
    FUEL_LEVELS.find((f) => f.label === fuelLevel)?.percent ?? 50;

  const activeZoneLabel =
    selectedZones.length > 0 ? selectedZones[selectedZones.length - 1] : 'Thân vỏ';

  const handleToggleZone = (zoneLabel: string) => {
    setSelectedZones((prev) =>
      prev.includes(zoneLabel)
        ? prev.filter((z) => z !== zoneLabel)
        : [...prev, zoneLabel]
    );
  };

  const handleCallCustomer = (phone?: string) => {
    if (!phone) return;
    Linking.openURL(`tel:${phone}`).catch(() => {
      showModal({
        type: 'error',
        title: 'Không thể mở trình gọi điện',
        message: `Số điện thoại khách hàng: ${phone}`,
      });
    });
  };

  const handleSmsCustomer = (phone?: string) => {
    if (!phone) return;
    Linking.openURL(`sms:${phone}`).catch(() => {
      showModal({
        type: 'error',
        title: 'Không thể mở trình nhắn tin',
        message: `Số điện thoại khách hàng: ${phone}`,
      });
    });
  };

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
      setImgFallback(false);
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

  const { refreshing, onRefresh } = useRefresh(async () => {
    if (vinInput.trim().length >= 5) {
      await handleLookupVin(vinInput);
    }
  });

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
      setImageZoneLabels((prev) => [...prev, activeZoneLabel]);
    }
  };

  const handlePickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      allowsMultipleSelection: true,
    });
    if (!result.canceled && result.assets.length > 0) {
      const uris = result.assets.map((a) => a.uri);
      const zoneTags = uris.map(() => activeZoneLabel);
      setIntakeImages((prev) => [...prev, ...uris]);
      setImageZoneLabels((prev) => [...prev, ...zoneTags]);
    }
  };

  const handleRemoveImage = (index: number) => {
    setIntakeImages((prev) => prev.filter((_, idx) => idx !== index));
    setImageZoneLabels((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleOpenImageViewer = (index: number) => {
    setViewerIndex(index);
    setViewerVisible(true);
  };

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

    const zonePrefix =
      selectedZones.length > 0 ? `[Vị trí kiểm tra: ${selectedZones.join(', ')}] ` : '';
    const finalSymptoms = initialSymptoms.startsWith('[Vị trí')
      ? initialSymptoms
      : `${zonePrefix}${initialSymptoms}`;

    setSubmitting(true);
    try {
      const response = await workshopService.createReception({
        vin: vehicle.vin,
        customer_id: vehicle.customer_id,
        intake_odometer: odoNumber,
        mileage_at_intake: odoNumber,
        fuel_level: fuelLevel,
        intake_images: intakeImages,
        initial_symptoms: finalSymptoms,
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
              label: 'Bảo dưỡng / Nhiên liệu',
              value: `${selectedMilestone / 1000}k km • Bình ${fuelLevel}`,
            },
            {
              label: 'Vùng kiểm tra & Ảnh',
              value: `${selectedZones.length} vùng • ${intakeImages.length} ảnh`,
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
              setImageZoneLabels([]);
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
          onPress: () => router.replace('/?step=login' as Href),
        },
      ],
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* HEADER */}
      <View style={styles.header}>
        <View style={{ flex: 1, marginRight: 10 }}>
          <Text style={styles.brandText}>
            MekongAuto <Text style={styles.brandAccent}>3S</Text>
          </Text>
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
        {/* THANH TIẾN TRÌNH 3 BƯỚC TRỰC QUAN */}
        <View style={styles.stepperBar}>
          {[
            { step: 1, label: 'Định danh VIN', done: true },
            { step: 2, label: 'Hồ sơ xe', done: !!vehicle },
            { step: 3, label: 'Lập Job Card', done: !!vehicle && intakeImages.length > 0 },
          ].map((item, idx) => (
            <React.Fragment key={item.step}>
              <View style={styles.stepItem}>
                <View
                  style={[
                    styles.stepCircle,
                    item.done && styles.stepCircleActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.stepNumber,
                      item.done && styles.stepNumberActive,
                    ]}
                  >
                    {item.step}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.stepLabel,
                    item.done && styles.stepLabelActive,
                  ]}
                >
                  {item.label}
                </Text>
              </View>
              {idx < 2 && (
                <View
                  style={[
                    styles.stepConnector,
                    !!vehicle && styles.stepConnectorActive,
                  ]}
                />
              )}
            </React.Fragment>
          ))}
        </View>

        {/* KHU VỰC 1: QUÉT & TRA CỨU MÃ VIN */}
        <View style={[styles.heroCard, SHADOWS.card]}>
          <View style={styles.cardHeaderRow}>
            <View>
              <Text style={styles.eyebrow}>BƯỚC 1 · TRA CỨU SỐ KHUNG</Text>
              <Text style={styles.sectionTitle}>Định danh phương tiện (VIN)</Text>
            </View>
            <View style={styles.vinCountBadge}>
              <Text style={styles.vinCountText}>{vinInput.length}/17</Text>
            </View>
          </View>

          <View style={styles.vinRow}>
            <View style={styles.vinInputWrap}>
              <Ionicons name="barcode-outline" size={18} color={COLORS.brand600} />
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
            <Text style={styles.quickLabel}>Mẫu thử:</Text>
            <TouchableOpacity
              style={[
                styles.chip,
                vinInput === 'VN1MEKONG20260001' && styles.chipActiveWarn,
              ]}
              onPress={() => {
                setVinInput('VN1MEKONG20260001');
                handleLookupVin('VN1MEKONG20260001');
              }}
            >
              <Ionicons name="warning-outline" size={12} color={COLORS.warning} />
              <Text style={styles.chipText}>VIN Có Triệu Hồi</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.chip,
                vinInput === 'VN1MEKONG20260002' && styles.chipActiveNormal,
              ]}
              onPress={() => {
                setVinInput('VN1MEKONG20260002');
                handleLookupVin('VN1MEKONG20260002');
              }}
            >
              <Ionicons name="shield-checkmark-outline" size={12} color={COLORS.success} />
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
                <Text style={styles.lookupBtnText}>Tra cứu Hồ sơ & Chiến dịch Triệu hồi</Text>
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
                CHIẾN DỊCH TRIỆU HỒI HÃNG • {recallAlert.campaign_code}
              </Text>
            </View>
            <Text style={styles.recallName}>{recallAlert.title}</Text>
            <Text style={styles.recallDesc}>{recallAlert.description}</Text>
            <View style={styles.recallAutoTagWrap}>
              <Ionicons name="checkmark-circle" size={14} color={COLORS.success} />
              <Text style={styles.recallAutoTag}>
                Đã tự động gắn hạng mục triệu hồi miễn phí vào Lệnh sửa chữa
              </Text>
            </View>
          </View>
        )}

        {/* KHU VỰC 2: THÔNG TIN HỒ SƠ XE KÈM ẢNH ĐỘNG THEO MODEL & NÚT GỌI 1 CHẠM */}
        {vehicle && (
          <View style={[styles.card, SHADOWS.card]}>
            <View style={styles.digitalTwinShowcase}>
              <View style={{ flex: 1 }}>
                <Text style={styles.eyebrow}>BƯỚC 2 · VEHICLE DIGITAL TWIN</Text>
                <Text style={styles.vehicleModelTitle}>{vehicle.model}</Text>
                <View style={styles.plateBadgeWrap}>
                  <Text style={styles.plateBadgeText}>{vehicle.license_plate}</Text>
                  <Text style={styles.yearBadgeText}>SX {vehicle.production_year}</Text>
                </View>
              </View>
              <View style={styles.carThumbContainer}>
                <Image
                  source={resolveVehicleImageSource(vehicle, imgFallback)}
                  onError={() => setImgFallback(true)}
                  style={styles.digitalTwinCarImg}
                  resizeMode="cover"
                />
                <View style={styles.bodyTypeTag}>
                  <Text style={styles.bodyTypeTagText}>
                    {getBodyTypeLabelVi(detectVehicleBodyType(vehicle.model))}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.infoGrid}>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Chủ sở hữu</Text>
                <Text style={styles.infoValue}>{vehicle.customer_name}</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>ODO lịch sử</Text>
                <Text style={styles.infoValue}>
                  {vehicle.current_mileage.toLocaleString('vi-VN')} km
                </Text>
              </View>
            </View>

            {/* THANH LIÊN HỆ KHÁCH HÀNG 1 CHẠM (CALL & SMS) */}
            <View style={styles.customerContactRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.infoLabel}>Số điện thoại liên hệ</Text>
                <Text style={styles.phoneText}>{vehicle.customer_phone}</Text>
              </View>
              <TouchableOpacity
                style={styles.quickActionCircle}
                onPress={() => handleCallCustomer(vehicle.customer_phone)}
              >
                <Ionicons name="call" size={16} color={COLORS.white} />
                <Text style={styles.quickActionCircleText}>Gọi ngay</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.quickActionOutline}
                onPress={() => handleSmsCustomer(vehicle.customer_phone)}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={16} color={COLORS.text} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* KHU VỰC 3: CHECKLIST TIẾP NHẬN & CHỤP ẢNH HIỆN TRẠNG */}
        {vehicle && (
          <View style={[styles.card, SHADOWS.card]}>
            <Text style={styles.eyebrow}>BƯỚC 3 · LẬP LỆNH SỬA CHỮA</Text>
            <Text style={styles.sectionTitle}>Checklist Tiếp nhận & Lập Job Card</Text>

            <Text style={styles.fieldLabel}>Số ODO thực tế lúc vào xưởng (km) *</Text>
            <View style={styles.odoInputWrap}>
              <Ionicons name="speedometer-outline" size={18} color={COLORS.brand600} />
              <TextInput
                style={styles.odoInput}
                keyboardType="numeric"
                value={intakeOdometer}
                onChangeText={setIntakeOdometer}
                placeholder="VD: 10000"
                placeholderTextColor={COLORS.placeholder}
              />
              <Text style={styles.odoUnit}>km</Text>
            </View>

            <Text style={styles.fieldLabel}>Mốc bảo dưỡng định kỳ</Text>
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

            <View style={styles.fuelLabelRow}>
              <Text style={[styles.fieldLabel, { marginTop: 0, marginBottom: 0 }]}>
                Mức nhiên liệu hiện tại *
              </Text>
              <Text style={styles.fuelPercentBadge}>
                ⛽ {fuelLevel} ({currentFuelPercent}%)
              </Text>
            </View>

            {/* THANH ĐỒNG HỒ BÁO XĂNG TRỰC QUAN */}
            <View style={styles.fuelGaugeTrack}>
              <View
                style={[
                  styles.fuelGaugeFill,
                  {
                    width: `${currentFuelPercent}%`,
                    backgroundColor:
                      currentFuelPercent <= 25
                        ? COLORS.warningBright
                        : currentFuelPercent === 100
                        ? COLORS.success
                        : COLORS.brand600,
                  },
                ]}
              />
            </View>

            <View style={styles.optionRow}>
              {FUEL_LEVELS.map((item) => (
                <TouchableOpacity
                  key={item.label}
                  style={[
                    styles.optionPill,
                    fuelLevel === item.label && styles.optionPillActive,
                  ]}
                  onPress={() => setFuelLevel(item.label)}
                >
                  <Text
                    style={[
                      styles.optionPillText,
                      fuelLevel === item.label && styles.optionPillTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* SƠ ĐỒ CHỌN VÙNG THÂN VỎ TRẦY XƯỚC (WALKAROUND ZONES) */}
            <View style={styles.photoHeaderRow}>
              <Text style={[styles.fieldLabel, { marginTop: 0, marginBottom: 0 }]}>
                Vùng kiểm tra thân vỏ & Ảnh hiện trạng
              </Text>
              <Text style={styles.photoCountTag}>
                Đang chọn: {activeZoneLabel}
              </Text>
            </View>

            <View style={styles.zoneWrapRow}>
              {BODY_ZONES.map((z) => {
                const isZoneSelected = selectedZones.includes(z.label);
                return (
                  <TouchableOpacity
                    key={z.id}
                    style={[
                      styles.zoneChip,
                      isZoneSelected && styles.zoneChipActive,
                    ]}
                    onPress={() => handleToggleZone(z.label)}
                  >
                    <Ionicons
                      name={z.icon}
                      size={13}
                      color={isZoneSelected ? COLORS.white : COLORS.muted}
                    />
                    <Text
                      style={[
                        styles.zoneChipText,
                        isZoneSelected && styles.zoneChipTextActive,
                      ]}
                    >
                      {z.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.photoActionRow}>
              <TouchableOpacity style={styles.photoBtn} onPress={handleTakePhoto}>
                <Ionicons name="camera-outline" size={16} color={COLORS.white} />
                <Text style={styles.photoBtnText}>Chụp ({activeZoneLabel})</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.photoBtnOutline} onPress={handlePickImage}>
                <Ionicons name="images-outline" size={16} color={COLORS.text} />
                <Text style={styles.photoBtnOutlineText}>Chọn từ thư viện</Text>
              </TouchableOpacity>
            </View>

            {intakeImages.length > 0 && (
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
                      <View style={styles.zoneTagOnThumb}>
                        <Text style={styles.zoneTagOnThumbText}>
                          {imageZoneLabels[idx] || 'Thân vỏ'}
                        </Text>
                      </View>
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
    paddingHorizontal: SPACING.lg,
    paddingVertical: 13,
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
    letterSpacing: 1.1,
    color: COLORS.brand600,
    marginTop: 2,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  logoutText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },

  scrollContent: { padding: SPACING.lg, paddingBottom: 40 },

  stepperBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.mist,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepCircleActive: {
    backgroundColor: COLORS.brand600,
  },
  stepNumber: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.muted,
  },
  stepNumberActive: {
    color: COLORS.white,
  },
  stepLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
  },
  stepLabelActive: {
    color: COLORS.text,
    fontWeight: '700',
  },
  stepConnector: {
    flex: 1,
    height: 1.5,
    backgroundColor: COLORS.line,
    marginHorizontal: 6,
  },
  stepConnectorActive: {
    backgroundColor: COLORS.brand200,
  },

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
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.sm,
  },
  vinCountBadge: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  vinCountText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.brand600,
  },
  eyebrow: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
    color: COLORS.muted,
    marginBottom: 4,
  },
  sectionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: COLORS.text,
    marginBottom: SPACING.sm,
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
  scanBtnText: {
    fontFamily: FONTS.semibold,
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 13,
  },

  quickVinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  quickLabel: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.muted },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.white,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  chipActiveWarn: {
    borderColor: COLORS.warningBright,
    backgroundColor: COLORS.warningSoft,
  },
  chipActiveNormal: {
    borderColor: COLORS.success,
    backgroundColor: COLORS.successSoft,
  },
  chipText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.text,
    fontWeight: '700',
  },

  lookupBtn: {
    marginTop: 14,
    height: 50,
    backgroundColor: COLORS.brand600,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  lookupBtnText: {
    fontFamily: FONTS.semibold,
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },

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
    fontSize: 11,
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
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
  recallAutoTagWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 10,
  },
  recallAutoTag: {
    fontFamily: FONTS.semibold,
    color: COLORS.success,
    fontWeight: '700',
    fontSize: 12,
  },

  digitalTwinShowcase: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.mist,
    borderRadius: RADIUS.lg,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  vehicleModelTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 2,
  },
  plateBadgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  plateBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.white,
    backgroundColor: COLORS.brand600,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  yearBadgeText: {
    fontFamily: FONTS.semibold,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.muted,
    backgroundColor: COLORS.white,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  carThumbContainer: {
    alignItems: 'center',
    marginLeft: 8,
  },
  digitalTwinCarImg: {
    width: 116,
    height: 70,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  bodyTypeTag: {
    marginTop: 4,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  bodyTypeTagText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.white,
  },

  infoGrid: { flexDirection: 'row', gap: 10 },
  infoItem: {
    flex: 1,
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
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: COLORS.muted,
    marginBottom: 4,
  },
  infoValue: {
    fontFamily: FONTS.semibold,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  customerContactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    backgroundColor: COLORS.mist,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  phoneText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.brand600,
  },
  quickActionCircle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.success,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  quickActionCircleText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  quickActionOutline: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
    justifyContent: 'center',
    alignItems: 'center',
  },

  fieldLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 16,
    marginBottom: 8,
  },
  odoInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 14,
    height: 50,
  },
  odoInput: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  odoUnit: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.muted,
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
  textArea: { height: 82, paddingTop: 12, textAlignVertical: 'top' },

  fuelLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  fuelPercentBadge: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.brand600,
  },
  fuelGaugeTrack: {
    height: 8,
    backgroundColor: COLORS.mist2,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    marginBottom: 10,
  },
  fuelGaugeFill: {
    height: '100%',
    borderRadius: RADIUS.pill,
  },

  optionRow: { flexDirection: 'row', gap: 8 },
  optionPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    backgroundColor: COLORS.mist,
  },
  optionPillActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  optionPillText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  optionPillTextActive: { color: COLORS.white, fontWeight: '700' },

  photoHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  photoCountTag: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.brand600,
  },
  zoneWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  zoneChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.mist,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  zoneChipActive: {
    backgroundColor: COLORS.brand600,
    borderColor: COLORS.brand600,
  },
  zoneChipText: {
    fontFamily: FONTS.semibold,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.muted,
  },
  zoneChipTextActive: {
    color: COLORS.white,
  },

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
  photoBtnText: {
    fontFamily: FONTS.semibold,
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 12,
  },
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
  photoBtnOutlineText: {
    fontFamily: FONTS.semibold,
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 12,
  },

  imageScroll: { marginTop: 12 },
  thumbWrapper: { marginRight: 10, position: 'relative' },
  thumbImage: {
    width: 92,
    height: 92,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  zoneTagOnThumb: {
    position: 'absolute',
    top: 5,
    left: 5,
    backgroundColor: 'rgba(36, 85, 235, 0.88)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  zoneTagOnThumbText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 8,
    fontWeight: '800',
  },
  zoomBadge: {
    position: 'absolute',
    bottom: 5,
    left: 5,
    backgroundColor: 'rgba(10,12,16,0.72)',
    paddingHorizontal: 7,
    paddingVertical: 2,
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
    backgroundColor: 'rgba(10,12,16,0.78)',
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeImgText: { color: COLORS.white, fontSize: 11, fontWeight: 'bold' },

  submitBtn: {
    marginTop: 22,
    height: 54,
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  submitBtnText: {
    fontFamily: FONTS.semibold,
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },

  scannerContainer: { flex: 1, backgroundColor: '#000' },
  scannerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    backgroundColor: COLORS.ink,
  },
  scannerTitle: {
    fontFamily: FONTS.semibold,
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 14,
  },
  closeScannerText: {
    fontFamily: FONTS.semibold,
    color: COLORS.errorBright,
    fontWeight: '700',
    fontSize: 14,
  },
  cameraPreview: { flex: 1 },
});