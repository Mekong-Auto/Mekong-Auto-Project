// src/app/(advisor)/index.tsx
import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';

import { CustomerVehicle, RecallAlert } from '../../types/database';
import { workshopService } from '../../services/workshopService';

const FUEL_LEVELS = ['1/4', '1/2', '3/4', 'Full'];
const MILESTONES = [5000, 10000, 20000, 40000];

export default function ServiceAdvisorIntakeScreen() {
  const router = useRouter();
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

  // Xử lý tra cứu số VIN và kiểm tra triệu hồi
  const handleLookupVin = async (vinToSearch?: string) => {
    const targetVin = (vinToSearch ?? vinInput).trim().toUpperCase();
    if (targetVin.length < 5) {
      Alert.alert('Lỗi', 'Vui lòng nhập hoặc quét mã số khung (VIN) hợp lệ!');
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

      // Nếu xe thuộc diện triệu hồi, tự động gắn hạng mục triệu hồi vào mô tả ban đầu
      if (recallData && !recallData.is_serviced) {
        setInitialSymptoms(
          `[TRIỆU HỒI ${recallData.campaign_code}] ${recallData.title}. Kiểm tra bảo dưỡng định kỳ.`
        );
      } else {
        setInitialSymptoms('Bảo dưỡng định kỳ theo mốc km, kiểm tra tổng quát.');
      }
    } catch (error: any) {
      setVehicle(null);
      setRecallAlert(null);
      Alert.alert('Không tìm thấy', error.message || 'Lỗi khi tra cứu hồ sơ VIN');
    } finally {
      setLoading(false);
    }
  };

  // Mở Camera quét Barcode / QR số VIN
  const handleOpenScanner = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        Alert.alert('Cấp quyền', 'Vui lòng cấp quyền Camera để quét mã VIN trên khung xe.');
        return;
      }
    }
    setIsScanning(true);
  };

  // Chụp ảnh hiện trạng xe bằng Camera
  const handleTakePhoto = async () => {
    const camPerm = await ImagePicker.requestCameraPermissionsAsync();
    if (!camPerm.granted) {
      Alert.alert('Cấp quyền', 'Cần cấp quyền Camera để chụp ảnh hiện trạng xe.');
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

  // Chọn ảnh hiện trạng xe từ Thư viện (Tiện khi test trên máy ảo/Web)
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

  // Gửi phiếu tiếp nhận xe lên Backend (POST /api/v1/services/reception)
  const handleSubmitIntake = async () => {
    if (!vehicle) {
      Alert.alert('Thiếu thông tin', 'Vui lòng tra cứu hoặc quét mã VIN trước!');
      return;
    }
    const odoNumber = Number(intakeOdometer);
    if (!intakeOdometer || isNaN(odoNumber) || odoNumber < vehicle.current_mileage) {
      Alert.alert(
        'Số ODO không hợp lệ',
        `Số km vào xưởng phải lớn hơn hoặc bằng mốc gần nhất (${vehicle.current_mileage} km).`
      );
      return;
    }
    if (!initialSymptoms.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập yêu cầu hoặc triệu chứng khách mô tả!');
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

      Alert.alert(
        'Tiếp nhận thành công',
        `Đã mở Lệnh sửa chữa: ${response.job_card_number}\nSố VIN: ${vehicle.vin}\nSố ảnh đính kèm: ${intakeImages.length} ảnh`,
        [
          {
            text: 'Tiếp nhận xe mới',
            onPress: () => {
              setVehicle(null);
              setRecallAlert(null);
              setIntakeImages([]);
              setInitialSymptoms('');
            },
          },
        ]
      );
    } catch (error) {
      Alert.alert('Lỗi', 'Không thể tạo lệnh sửa chữa lúc này.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.brandText}>🛞 MekongAuto 3S</Text>
          <Text style={styles.roleBadge}>SERVICE ADVISOR • TIẾP NHẬN XƯỞNG</Text>
        </View>
        <TouchableOpacity style={styles.logoutBtn} onPress={() => router.replace('/')}>
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* KHU VỰC 1: QUÉT & TRA CỨU MÃ VIN */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>1. Định danh phương tiện (VIN 17 ký tự)</Text>
          <View style={styles.vinRow}>
            <TextInput
              style={styles.vinInput}
              placeholder="Nhập hoặc quét mã VIN..."
              placeholderTextColor="#999"
              value={vinInput}
              onChangeText={setVinInput}
              autoCapitalize="characters"
              maxLength={17}
            />
            <TouchableOpacity style={styles.scanBtn} onPress={handleOpenScanner}>
              <Text style={styles.scanBtnText}>📷 Quét</Text>
            </TouchableOpacity>
          </View>

          {/* Gợi ý chọn nhanh VIN mẫu để test */}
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
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.lookupBtnText}>Kiểm tra Hồ sơ VIN & Triệu hồi</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* CẢNH BÁO TRIỆU HỒI ĐỎ (NẾU XE THUỘC DIỆN RECALL) */}
        {recallAlert && !recallAlert.is_serviced && (
          <View style={styles.recallBanner}>
            <Text style={styles.recallTitle}>
              ⚠️ CẢNH BÁO TRIỆU HỒI HÃNG ({recallAlert.campaign_code})
            </Text>
            <Text style={styles.recallName}>{recallAlert.title}</Text>
            <Text style={styles.recallDesc}>{recallAlert.description}</Text>
            <Text style={styles.recallAutoTag}>
              ✓ Đã tự động đính kèm hạng mục triệu hồi vào phiếu tiếp nhận
            </Text>
          </View>
        )}

        {/* KHU VỰC 2: THÔNG TIN HỒ SƠ XE */}
        {vehicle && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>2. Hồ sơ xe & Chủ sở hữu</Text>
            <View style={styles.infoGrid}>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Biển số xe</Text>
                <Text style={styles.infoValueHighlight}>{vehicle.license_plate}</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>ODO gần nhất</Text>
                <Text style={styles.infoValue}>{vehicle.current_mileage.toLocaleString()} km</Text>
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
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>3. Checklist Tiếp nhận & Lập Job Card</Text>

            <Text style={styles.fieldLabel}>Số ODO thực tế lúc vào xưởng (km) *</Text>
            <TextInput
              style={styles.inputBox}
              keyboardType="numeric"
              value={intakeOdometer}
              onChangeText={setIntakeOdometer}
              placeholder="VD: 10000"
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

            <Text style={styles.fieldLabel}>Hình ảnh hiện trạng xe / vết trầy xước (intake_images)</Text>
            <View style={styles.photoActionRow}>
              <TouchableOpacity style={styles.photoBtn} onPress={handleTakePhoto}>
                <Text style={styles.photoBtnText}>📸 Chụp ảnh mới</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.photoBtnOutline} onPress={handlePickImage}>
                <Text style={styles.photoBtnOutlineText}>🖼️ Chọn từ thư viện</Text>
              </TouchableOpacity>
            </View>

            {intakeImages.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imageScroll}>
                {intakeImages.map((uri, idx) => (
                  <View key={idx} style={styles.thumbWrapper}>
                    <Image source={{ uri }} style={styles.thumbImage} />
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

            <Text style={styles.fieldLabel}>Yêu cầu khách hàng / Triệu chứng ban đầu *</Text>
            <TextInput
              style={[styles.inputBox, styles.textArea]}
              multiline
              numberOfLines={3}
              value={initialSymptoms}
              onChangeText={setInitialSymptoms}
              placeholder="Ghi nhận vết xước, tiếng kêu lạ hoặc yêu cầu bảo dưỡng..."
            />

            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleSubmitIntake}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.submitBtnText}>Lập Lệnh Sửa Chữa (Job Card) →</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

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
  safeArea: { flex: 1, backgroundColor: '#F5F6FA' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
  },
  brandText: { fontSize: 18, fontWeight: '800', color: '#111' },
  roleBadge: { fontSize: 11, fontWeight: '700', color: '#1A56DB', marginTop: 2 },
  logoutBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F1F2F6',
  },
  logoutText: { fontSize: 12, fontWeight: '600', color: '#333' },

  scrollContent: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#ECEEF2',
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111', marginBottom: 12 },

  vinRow: { flexDirection: 'row', gap: 10 },
  vinInput: {
    flex: 1,
    height: 48,
    backgroundColor: '#F7F8FA',
    borderWidth: 1,
    borderColor: '#E2E5EC',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: '600',
    color: '#111',
  },
  scanBtn: {
    backgroundColor: '#111111',
    paddingHorizontal: 16,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },

  quickVinRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  quickLabel: { fontSize: 12, color: '#666' },
  chip: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  chipText: { fontSize: 12, color: '#1A56DB', fontWeight: '600' },

  lookupBtn: {
    marginTop: 14,
    height: 48,
    backgroundColor: '#1A56DB',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lookupBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },

  recallBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#EF4444',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  recallTitle: { color: '#B91C1C', fontWeight: '800', fontSize: 14, marginBottom: 4 },
  recallName: { color: '#111', fontWeight: '700', fontSize: 15, marginBottom: 4 },
  recallDesc: { color: '#4B5563', fontSize: 13, lineHeight: 18 },
  recallAutoTag: { marginTop: 8, color: '#15803D', fontWeight: '700', fontSize: 12 },

  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  infoItem: { width: '47%', backgroundColor: '#F8FAFC', padding: 10, borderRadius: 10 },
  infoLabel: { fontSize: 11, color: '#64748B', marginBottom: 2 },
  infoValue: { fontSize: 14, fontWeight: '700', color: '#1E293B' },
  infoValueHighlight: { fontSize: 15, fontWeight: '800', color: '#1A56DB' },
  modelSubText: { marginTop: 10, fontSize: 13, fontWeight: '600', color: '#475569' },

  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#334155', marginTop: 14, marginBottom: 8 },
  inputBox: {
    backgroundColor: '#F7F8FA',
    borderWidth: 1,
    borderColor: '#E2E5EC',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 15,
    color: '#111',
  },
  textArea: { height: 84, paddingTop: 12, textAlignVertical: 'top' },

  optionRow: { flexDirection: 'row', gap: 8 },
  optionPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E5EC',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  optionPillActive: { backgroundColor: '#111111', borderColor: '#111111' },
  optionPillText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  optionPillTextActive: { color: '#FFFFFF' },

  photoActionRow: { flexDirection: 'row', gap: 10 },
  photoBtn: {
    flex: 1,
    height: 44,
    backgroundColor: '#111',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoBtnText: { color: '#FFF', fontWeight: '600', fontSize: 13 },
  photoBtnOutline: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderColor: '#111',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoBtnOutlineText: { color: '#111', fontWeight: '600', fontSize: 13 },

  imageScroll: { marginTop: 12 },
  thumbWrapper: { marginRight: 10, position: 'relative' },
  thumbImage: { width: 80, height: 80, borderRadius: 10 },
  removeImgBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(0,0,0,0.7)',
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeImgText: { color: '#FFF', fontSize: 11, fontWeight: 'bold' },

  submitBtn: {
    marginTop: 22,
    height: 52,
    backgroundColor: '#1A56DB',
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },

  scannerContainer: { flex: 1, backgroundColor: '#000' },
  scannerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
    backgroundColor: '#111',
  },
  scannerTitle: { color: '#FFF', fontWeight: '700', fontSize: 15 },
  closeScannerText: { color: '#EF4444', fontWeight: '700', fontSize: 15 },
  cameraPreview: { flex: 1 },
});