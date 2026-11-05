// src/app/sales/dashboard.tsx
import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';

import {
  Lead,
  VehicleInventoryItem,
  AIClassification,
} from '../../types/database';
import { salesService } from '../../services/salesService';

type SalesTab = 'LEADS' | 'INVENTORY' | 'QUOTE';

// Hạn mức chiết khấu tối đa nhân viên Sales được tự quyết (20 triệu VNĐ)
const MAX_STAFF_DISCOUNT = 20000000;
const PLATE_FEE = 20000000; // Phí biển số dự tính

export default function SalesDashboardScreen() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<SalesTab>('LEADS');
  const [loading, setLoading] = useState(true);

  // Dữ liệu chung
  const [leads, setLeads] = useState<Lead[]>([]);
  const [inventory, setInventory] = useState<VehicleInventoryItem[]>([]);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  // State Đặt lịch lái thử (Mục 4)
  const [appointmentDate, setAppointmentDate] = useState('05/11/2026 - 09:30');
  const [licenseUri, setLicenseUri] = useState<string | null>(null);
  const [submittingTD, setSubmittingTD] = useState(false);

  // State Báo giá nhanh (Mục 5)
  const [selectedVariantCar, setSelectedVariantCar] = useState<VehicleInventoryItem | null>(null);
  const [discountInput, setDiscountInput] = useState('15000000');
  const [insuranceInput, setInsuranceInput] = useState('12000000');
  const [submittingQuote, setSubmittingQuote] = useState(false);

  const loadSalesData = async () => {
    setLoading(true);
    try {
      const [leadsData, invData] = await Promise.all([
        salesService.getAssignedLeads(),
        salesService.getVehicleInventory(),
      ]);
      setLeads(leadsData);
      setInventory(invData);
      if (!selectedLead && leadsData.length > 0) setSelectedLead(leadsData[0]);
      if (!selectedVariantCar && invData.length > 0) setSelectedVariantCar(invData[0]);
    } catch (error) {
      Alert.alert('Lỗi', 'Không thể tải dữ liệu phân hệ Bán hàng.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSalesData();
  }, []);

  // Chụp/Chọn ảnh Bằng lái xe cho lịch hẹn lái thử
  const handlePickLicensePhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setLicenseUri(result.assets[0].uri);
    }
  };

  const handleTakeLicensePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Cấp quyền', 'Cần quyền Camera để chụp ảnh bằng lái xe của khách.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (!result.canceled && result.assets[0]?.uri) {
      setLicenseUri(result.assets[0].uri);
    }
  };

  // Gửi yêu cầu đặt lịch lái thử
  const handleScheduleTestDrive = async () => {
    if (!selectedLead) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn khách hàng tiềm năng (Lead)!');
      return;
    }
    if (!licenseUri) {
      Alert.alert(
        'Bắt buộc theo CSDL',
        'Vui lòng chụp hoặc đính kèm ảnh Bằng lái xe hợp lệ (license_image_url) trước khi đặt lịch lái thử!'
      );
      return;
    }

    setSubmittingTD(true);
    try {
      const testDriveCar =
        inventory.find((v) => v.status === 'TEST_DRIVE') || inventory[0];
      await salesService.createTestDrive({
        lead_id: selectedLead.lead_id,
        customer_id: selectedLead.customer_id || 'cust-temp',
        vehicle_inventory_id: testDriveCar.vin,
        sales_staff_id: 'sales-uuid-01',
        appointment_date: appointmentDate,
        license_image_url: licenseUri,
        feedback_notes: `Khách ${selectedLead.customer_name} đăng ký lái thử ngoài showroom`,
      });
      await loadSalesData();
      Alert.alert(
        'Đặt lịch lái thử thành công',
        `Khách hàng: ${selectedLead.customer_name}\nXe lái thử: ${testDriveCar.vin}\nThời gian: ${appointmentDate}\nTrạng thái Lead đã cập nhật sang: TEST_DRIVEN.`
      );
    } catch (error) {
      Alert.alert('Lỗi', 'Không thể tạo lịch hẹn lái thử.');
    } finally {
      setSubmittingTD(false);
    }
  };

  // Xử lý Giữ VIN & Tình huống 1 (Tranh chấp giữ xe đồng thời)
  const handleHoldVin = async (car: VehicleInventoryItem, simulateConflict = false) => {
    if (!selectedLead) {
      Alert.alert('Chọn khách hàng', 'Vui lòng chọn khách hàng trước khi giữ VIN.');
      return;
    }
    try {
      const result = await salesService.reserveVin(
        car.vin,
        selectedLead.lead_id,
        simulateConflict
      );
      await loadSalesData();

      if (result.conflictSuggestion) {
        const alt = result.conflictSuggestion;
        Alert.alert(
          '⚠️ CẢNH BÁO TRÙNG VIN (Tình huống 1)',
          `Chiếc xe ${car.vin} (${car.color}) vừa được Tư vấn viên khác khóa giữ thành công cách đây vài giây!\n\n💡 GỢI Ý TỰ ĐỘNG TỪ HỆ THỐNG:\nHiện có xe cùng phiên bản đang về từ hãng:\n• Số VIN: ${alt.vin}\n• Tình trạng: ${alt.location}\n\nBạn có muốn Đặt giữ chỗ trước (PRE_ORDER_INCOMING) cho khách ${selectedLead.customer_name} không?`,
          [
            { text: 'Đóng', style: 'cancel' },
            {
              text: 'Giữ xe đang về ngay',
              onPress: () => handleHoldVin(alt, false),
            },
          ]
        );
        return;
      }

      if (result.reservation) {
        Alert.alert(
          '🔒 Đã gửi lệnh Giữ VIN thành công',
          `Số VIN: ${result.reservation.vin}\nKhách hàng: ${selectedLead.customer_name}\nLoại giữ: ${result.reservation.hold_type}\nTrạng thái: ${result.reservation.status}\nHiệu lực: ${result.reservation.expires_at}`
        );
      }
    } catch (error: any) {
      Alert.alert('Lỗi', error.message || 'Không thể giữ VIN.');
    }
  };

  // Tính toán Báo giá nhanh lăn bánh (Bảng sales_quotations)
  const basePrice = selectedVariantCar?.listed_price || 0;
  const discountAmount = Number(discountInput) || 0;
  const registrationFee = Math.round(basePrice * 0.1); // Thuế trước bạ 10%
  const insuranceFee = Number(insuranceInput) || 0;
  const totalRollingPrice =
    basePrice - discountAmount + registrationFee + insuranceFee + PLATE_FEE;
  const requiresManagerApproval = discountAmount > MAX_STAFF_DISCOUNT;

  const handleCreateQuote = async () => {
    if (!selectedLead || !selectedVariantCar) return;
    setSubmittingQuote(true);
    try {
      const approvalStatus = requiresManagerApproval ? 'PENDING' : 'APPROVED';
      const created = await salesService.submitQuickQuote({
        lead_id: selectedLead.lead_id,
        variant_id: selectedVariantCar.variant_id,
        sales_staff_id: 'sales-uuid-01',
        base_price: basePrice,
        discount_amount: discountAmount,
        registration_fee_estimated: registrationFee,
        insurance_estimated: insuranceFee,
        total_amount: totalRollingPrice,
        requires_manager_approval: requiresManagerApproval,
        approval_status: approvalStatus,
      });

      Alert.alert(
        requiresManagerApproval
          ? 'Đã gửi trình Trưởng phòng (SALES_MANAGER)'
          : 'Tạo Báo giá nhanh thành công',
        `Mã báo giá: ${created.quotation_id}\nKhách hàng: ${selectedLead.customer_name}\nTổng lăn bánh: ${totalRollingPrice.toLocaleString('vi-VN')} đ\nTrạng thái: ${approvalStatus}${
          requiresManagerApproval
            ? '\n(Do chiết khấu vượt hạn mức 20 triệu VNĐ của nhân viên)'
            : ''
        }`
      );
    } catch (error) {
      Alert.alert('Lỗi', 'Không thể tạo báo giá.');
    } finally {
      setSubmittingQuote(false);
    }
  };

  const renderAIBadge = (cls: AIClassification, score: number) => {
    if (cls === 'HOT') {
      return (
        <View style={[styles.aiBadge, { backgroundColor: '#FEE2E2' }]}>
          <Text style={[styles.aiBadgeText, { color: '#DC2626' }]}>
            🔥 HOT • {score}đ
          </Text>
        </View>
      );
    }
    if (cls === 'WARM') {
      return (
        <View style={[styles.aiBadge, { backgroundColor: '#FEF3C7' }]}>
          <Text style={[styles.aiBadgeText, { color: '#D97706' }]}>
            ⚡ WARM • {score}đ
          </Text>
        </View>
      );
    }
    return (
      <View style={[styles.aiBadge, { backgroundColor: '#E0F2FE' }]}>
        <Text style={[styles.aiBadgeText, { color: '#0284C7' }]}>
          ❄️ COLD • {score}đ
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.brandText}>🛞 MekongAuto</Text>
          <Text style={styles.roleBadge}>CAR SALES STAFF • TƯ VẤN BÁN HÀNG</Text>
        </View>
        <TouchableOpacity style={styles.logoutBtn} onPress={() => router.replace('/')}>
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </TouchableOpacity>
      </View>

      {/* THANH CHUYỂN 3 NGHIỆP VỤ CHÍNH CỦA SALES */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'LEADS' && styles.tabItemActive]}
          onPress={() => setActiveTab('LEADS')}
        >
          <Text style={[styles.tabText, activeTab === 'LEADS' && styles.tabTextActive]}>
            1. Lead AI & Lái thử
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'INVENTORY' && styles.tabItemActive]}
          onPress={() => setActiveTab('INVENTORY')}
        >
          <Text style={[styles.tabText, activeTab === 'INVENTORY' && styles.tabTextActive]}>
            2. Kho VIN & Giữ xe
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'QUOTE' && styles.tabItemActive]}
          onPress={() => setActiveTab('QUOTE')}
        >
          <Text style={[styles.tabText, activeTab === 'QUOTE' && styles.tabTextActive]}>
            3. Báo giá nhanh
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#1A56DB" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* ========================================================= */}
          {/* TAB 1: DANH SÁCH LEAD CHẤM ĐIỂM AI & ĐẶT LỊCH LÁI THỬ     */}
          {/* ========================================================= */}
          {activeTab === 'LEADS' && (
            <>
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>
                  Khách tiềm năng được giao (AI Lead Scoring)
                </Text>
                <Text style={styles.subHint}>
                  Chạm vào một khách hàng để chọn thao tác Lái thử / Giữ VIN / Báo giá:
                </Text>

                {leads.map((lead) => {
                  const isSelected = selectedLead?.lead_id === lead.lead_id;
                  return (
                    <TouchableOpacity
                      key={lead.lead_id}
                      style={[styles.leadItem, isSelected && styles.leadItemSelected]}
                      onPress={() => setSelectedLead(lead)}
                    >
                      <View style={styles.leadTopRow}>
                        <Text style={styles.leadName}>{lead.customer_name}</Text>
                        {renderAIBadge(lead.ai_classification, lead.ai_score)}
                      </View>
                      <Text style={styles.leadCar}>{lead.interested_model_name}</Text>
                      <View style={styles.leadMetaRow}>
                        <Text style={styles.leadMeta}>📞 {lead.customer_phone}</Text>
                        <Text style={styles.leadStatusTag}>Trạng thái: {lead.lead_status}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* FORM ĐẶT LỊCH LÁI THỬ KÈM CHỤP ẢNH BẰNG LÁI */}
              {selectedLead && (
                <View style={styles.card}>
                  <Text style={styles.sectionTitle}>
                    Đặt lịch lái thử cho: {selectedLead.customer_name}
                  </Text>

                  <Text style={styles.fieldLabel}>Thời gian hẹn lái thử (appointment_date)</Text>
                  <TextInput
                    style={styles.inputBox}
                    value={appointmentDate}
                    onChangeText={setAppointmentDate}
                  />

                  <Text style={styles.fieldLabel}>
                    Ảnh bằng lái xe hợp lệ (license_image_url) *
                  </Text>
                  <View style={styles.photoRow}>
                    <TouchableOpacity style={styles.photoBtn} onPress={handleTakeLicensePhoto}>
                      <Text style={styles.photoBtnText}>📸 Chụp bằng lái</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.photoBtnOutline} onPress={handlePickLicensePhoto}>
                      <Text style={styles.photoBtnOutlineText}>🖼️ Chọn ảnh mẫu</Text>
                    </TouchableOpacity>
                  </View>

                  {licenseUri && (
                    <Image source={{ uri: licenseUri }} style={styles.licensePreview} />
                  )}

                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={handleScheduleTestDrive}
                    disabled={submittingTD}
                  >
                    <Text style={styles.primaryBtnText}>
                      {submittingTD ? 'Đang xử lý...' : 'Xác nhận Lịch Lái Thử →'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </>
          )}

          {/* ========================================================= */}
          {/* TAB 2: TRA CỨU KHO XE THEO VIN & KHÓA GIỮ XE (HOLD VIN)    */}
          {/* ========================================================= */}
          {activeTab === 'INVENTORY' && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Tồn kho theo số khung (VIN)</Text>
              <Text style={styles.subHint}>
                Đang thao tác giữ xe cho khách:{' '}
                <Text style={{ fontWeight: '800', color: '#1A56DB' }}>
                  {selectedLead?.customer_name}
                </Text>
              </Text>

              {inventory.map((car) => {
                const isHeld = car.status === 'HOLD';
                const isIncoming = car.status === 'INCOMING';
                return (
                  <View key={car.vin} style={styles.vinCard}>
                    <View style={styles.leadTopRow}>
                      <Text style={styles.vinCode}>{car.vin}</Text>
                      <View
                        style={[
                          styles.statusPill,
                          isHeld
                            ? { backgroundColor: '#FEE2E2' }
                            : isIncoming
                            ? { backgroundColor: '#FEF3C7' }
                            : { backgroundColor: '#DCFCE7' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            isHeld
                              ? { color: '#B91C1C' }
                              : isIncoming
                              ? { color: '#B45309' }
                              : { color: '#15803D' },
                          ]}
                        >
                          {car.status}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.carTitle}>
                      {car.model_name} • {car.variant_name}
                    </Text>
                    <Text style={styles.carMeta}>🎨 Màu: {car.color}</Text>
                    <Text style={styles.carMeta}>📍 Vị trí: {car.location}</Text>
                    <Text style={styles.carPrice}>
                      Giá niêm yết: {car.listed_price?.toLocaleString('vi-VN')} đ
                    </Text>

                    {!isHeld && car.status !== 'TEST_DRIVE' && (
                      <View style={styles.holdBtnRow}>
                        <TouchableOpacity
                          style={styles.holdBtn}
                          onPress={() => handleHoldVin(car, false)}
                        >
                          <Text style={styles.holdBtnText}>
                            🔒 {isIncoming ? 'Giữ xe đang về' : 'Khóa giữ VIN'}
                          </Text>
                        </TouchableOpacity>

                        {/* Nút demo Tình huống 1 trong đề tài */}
                        {car.vin === 'VN1PICKUP2026RED1' && (
                          <TouchableOpacity
                            style={styles.conflictBtn}
                            onPress={() => handleHoldVin(car, true)}
                          >
                            <Text style={styles.conflictBtnText}>
                              ⚡ Test Trùng VIN (TH1)
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}

          {/* ========================================================= */}
          {/* TAB 3: BÁO GIÁ NHANH LĂN BÁNH & KIỂM TRA HẠN MỨC DUYỆT     */}
          {/* ========================================================= */}
          {activeTab === 'QUOTE' && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Tính Báo giá nhanh lăn bánh</Text>
              <Text style={styles.subHint}>
                Khách hàng: {selectedLead?.customer_name} ({selectedLead?.ai_classification})
              </Text>

              <Text style={styles.fieldLabel}>Chọn phiên bản xe báo giá</Text>
              {inventory.slice(0, 3).map((car) => (
                <TouchableOpacity
                  key={car.vin}
                  style={[
                    styles.variantSelectBtn,
                    selectedVariantCar?.vin === car.vin && styles.variantSelectBtnActive,
                  ]}
                  onPress={() => setSelectedVariantCar(car)}
                >
                  <Text
                    style={[
                      styles.variantSelectText,
                      selectedVariantCar?.vin === car.vin && { color: '#FFF' },
                    ]}
                  >
                    {car.model_name} - {car.variant_name} ({car.listed_price?.toLocaleString('vi-VN')}đ)
                  </Text>
                </TouchableOpacity>
              ))}

              <Text style={styles.fieldLabel}>
                Giảm giá / Chiết khấu (VNĐ) — Hạn mức tự quyết tối đa 20.000.000đ
              </Text>
              <TextInput
                style={styles.inputBox}
                keyboardType="numeric"
                value={discountInput}
                onChangeText={setDiscountInput}
              />

              {requiresManagerApproval && (
                <View style={styles.warningBox}>
                  <Text style={styles.warningText}>
                    ⚠️ Mức giảm giá vượt hạn mức 20 triệu VNĐ! Hệ thống sẽ tự động gắn cờ
                    requires_manager_approval = true và chuyển trạng thái sang PENDING chờ
                    SALES_MANAGER phê duyệt.
                  </Text>
                </View>
              )}

              <Text style={styles.fieldLabel}>Bảo hiểm vật chất dự tính (VNĐ)</Text>
              <TextInput
                style={styles.inputBox}
                keyboardType="numeric"
                value={insuranceInput}
                onChangeText={setInsuranceInput}
              />

              {/* BẢNG TỔNG HỢP CHI PHÍ LĂN BÁNH */}
              <View style={styles.quoteSummary}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Giá niêm yết (base_price):</Text>
                  <Text style={styles.summaryVal}>{basePrice.toLocaleString('vi-VN')} đ</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Chiết khấu (discount_amount):</Text>
                  <Text style={[styles.summaryVal, { color: '#DC2626' }]}>
                    - {discountAmount.toLocaleString('vi-VN')} đ
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Thuế trước bạ tạm tính (10%):</Text>
                  <Text style={styles.summaryVal}>{registrationFee.toLocaleString('vi-VN')} đ</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Bảo hiểm + Phí đăng ký biển số:</Text>
                  <Text style={styles.summaryVal}>
                    {(insuranceFee + PLATE_FEE).toLocaleString('vi-VN')} đ
                  </Text>
                </View>
                <View style={[styles.summaryRow, styles.summaryTotalRow]}>
                  <Text style={styles.totalLabel}>TỔNG LĂN BÁNH:</Text>
                  <Text style={styles.totalVal}>
                    {totalRollingPrice.toLocaleString('vi-VN')} đ
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handleCreateQuote}
                disabled={submittingQuote}
              >
                <Text style={styles.primaryBtnText}>
                  {requiresManagerApproval
                    ? 'Gửi Yêu cầu Duyệt Chiết Khấu →'
                    : 'Xuất Báo Giá Nhanh Cho Khách →'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}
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
  roleBadge: { fontSize: 11, fontWeight: '700', color: '#B45309', marginTop: 2 },
  logoutBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F1F2F6',
  },
  logoutText: { fontSize: 12, fontWeight: '600', color: '#333' },

  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
  },
  tabItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  tabItemActive: { backgroundColor: '#111111' },
  tabText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  tabTextActive: { color: '#FFFFFF' },

  scrollContent: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#ECEEF2',
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#111', marginBottom: 4 },
  subHint: { fontSize: 12, color: '#64748B', marginBottom: 12 },

  leadItem: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    marginBottom: 10,
    backgroundColor: '#F8FAFC',
  },
  leadItemSelected: { borderColor: '#1A56DB', backgroundColor: '#EFF6FF' },
  leadTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  leadName: { fontSize: 15, fontWeight: '800', color: '#1E293B' },
  aiBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  aiBadgeText: { fontSize: 11, fontWeight: '800' },
  leadCar: { fontSize: 13, fontWeight: '600', color: '#1A56DB', marginTop: 4 },
  leadMetaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  leadMeta: { fontSize: 12, color: '#64748B' },
  leadStatusTag: { fontSize: 11, fontWeight: '700', color: '#475569' },

  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 12, marginBottom: 6 },
  inputBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    fontWeight: '600',
    color: '#111',
  },
  photoRow: { flexDirection: 'row', gap: 10 },
  photoBtn: {
    flex: 1,
    height: 42,
    backgroundColor: '#111',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoBtnText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  photoBtnOutline: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderColor: '#111',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoBtnOutlineText: { color: '#111', fontSize: 12, fontWeight: '700' },
  licensePreview: { width: '100%', height: 140, borderRadius: 10, marginTop: 10 },

  primaryBtn: {
    marginTop: 18,
    height: 48,
    backgroundColor: '#1A56DB',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },

  vinCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
    backgroundColor: '#F8FAFC',
  },
  vinCode: { fontSize: 14, fontWeight: '800', color: '#111' },
  statusPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  carTitle: { fontSize: 14, fontWeight: '700', color: '#1A56DB', marginTop: 6 },
  carMeta: { fontSize: 12, color: '#475569', marginTop: 2 },
  carPrice: { fontSize: 13, fontWeight: '800', color: '#111', marginTop: 6 },
  holdBtnRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  holdBtn: {
    flex: 1,
    height: 40,
    backgroundColor: '#111',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  holdBtnText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  conflictBtn: {
    flex: 1,
    height: 40,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  conflictBtnText: { color: '#B91C1C', fontSize: 12, fontWeight: '800' },

  variantSelectBtn: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginBottom: 6,
    backgroundColor: '#F8FAFC',
  },
  variantSelectBtnActive: { backgroundColor: '#111', borderColor: '#111' },
  variantSelectText: { fontSize: 12, fontWeight: '700', color: '#1E293B' },

  warningBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#F87171',
  },
  warningText: { fontSize: 11, color: '#B91C1C', fontWeight: '600', lineHeight: 16 },

  quoteSummary: {
    marginTop: 16,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  summaryLabel: { fontSize: 12, color: '#64748B' },
  summaryVal: { fontSize: 12, fontWeight: '700', color: '#1E293B' },
  summaryTotalRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#CBD5E1',
  },
  totalLabel: { fontSize: 14, fontWeight: '800', color: '#111' },
  totalVal: { fontSize: 16, fontWeight: '800', color: '#1A56DB' },
});