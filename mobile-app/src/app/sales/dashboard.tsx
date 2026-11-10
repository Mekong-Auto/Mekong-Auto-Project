// src/app/sales/dashboard.tsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Href, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';

import {
  Lead,
  VehicleInventoryItem,
  AIClassification,
} from '../../types/database';
import { salesService } from '../../services/salesService';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../theme/tokens';
import { useLuxuryModal } from '../../components/LuxuryModal';
import { useRefresh } from '../../hooks/useRefresh';
import { ImageViewer } from '../../components/ImageViewer';

type SalesTab = 'LEADS' | 'INVENTORY' | 'QUOTE';
type LeadFilterType = 'ALL' | AIClassification;

// Hạn mức chiết khấu tối đa nhân viên Sales được tự quyết (20 triệu VNĐ)
const MAX_STAFF_DISCOUNT = 20000000;
const PLATE_FEE = 20000000;

/**
 * Chuẩn hóa chuỗi tiếng Việt: bỏ dấu, chuyển chữ thường để tìm kiếm không phân biệt hoa thường/dấu
 */
const normalizeViText = (input?: string): string => {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
};

export default function SalesDashboardScreen() {
  const router = useRouter();
  const { showModal } = useLuxuryModal();
  const [activeTab, setActiveTab] = useState<SalesTab>('LEADS');
  const [loading, setLoading] = useState(true);

  // Dữ liệu chung
  const [leads, setLeads] = useState<Lead[]>([]);
  const [inventory, setInventory] = useState<VehicleInventoryItem[]>([]);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  // State Bộ lọc Lead AI (Tab 1)
  const [leadFilter, setLeadFilter] = useState<LeadFilterType>('ALL');

  // State Tìm kiếm Kho VIN (Tab 2) có debounce ~250ms
  const [vinSearchInput, setVinSearchInput] = useState('');
  const [debouncedVinQuery, setDebouncedVinQuery] = useState('');

  // State Đặt lịch lái thử (Mục 4)
  const [appointmentDate, setAppointmentDate] = useState('05/11/2026 - 09:30');
  const [licenseUri, setLicenseUri] = useState<string | null>(null);
  const [submittingTD, setSubmittingTD] = useState(false);

  // State xem ảnh bằng lái toàn màn hình (ImageViewer)
  const [licenseViewerVisible, setLicenseViewerVisible] = useState(false);

  // State Báo giá nhanh (Mục 5)
  const [selectedVariantCar, setSelectedVariantCar] =
    useState<VehicleInventoryItem | null>(null);
  const [discountInput, setDiscountInput] = useState('15000000');
  const [insuranceInput, setInsuranceInput] = useState('12000000');
  const [submittingQuote, setSubmittingQuote] = useState(false);

  // Debounce ~250ms cho ô tìm kiếm Kho VIN
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedVinQuery(vinSearchInput);
    }, 250);
    return () => clearTimeout(timer);
  }, [vinSearchInput]);

  const loadSalesData = useCallback(
    async (showSpinner = true) => {
      if (showSpinner) setLoading(true);
      try {
        const [leadsData, invData] = await Promise.all([
          salesService.getAssignedLeads(),
          salesService.getVehicleInventory(),
        ]);
        setLeads(leadsData);
        setInventory(invData);
        setSelectedLead((prev) => prev ?? (leadsData[0] || null));
        setSelectedVariantCar((prev) => prev ?? (invData[0] || null));
      } catch {
        showModal({
          type: 'error',
          title: 'Lỗi tải dữ liệu',
          message: 'Không thể tải dữ liệu phân hệ Tư vấn bán hàng lúc này.',
        });
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [showModal]
  );

  useEffect(() => {
    loadSalesData(true);
  }, [loadSalesData]);

  // Hook Pull-to-Refresh (~800ms)
  const { refreshing, onRefresh } = useRefresh(async () => {
    await loadSalesData(false);
  });

  // Đếm số lượng Lead theo từng phân nhóm AI
  const countHot = useMemo(
    () => leads.filter((l) => l.ai_classification === 'HOT').length,
    [leads]
  );
  const countWarm = useMemo(
    () => leads.filter((l) => l.ai_classification === 'WARM').length,
    [leads]
  );
  const countCold = useMemo(
    () => leads.filter((l) => l.ai_classification === 'COLD').length,
    [leads]
  );

  // Danh sách Lead sau khi lọc theo chip
  const filteredLeads = useMemo(() => {
    if (leadFilter === 'ALL') return leads;
    return leads.filter((l) => l.ai_classification === leadFilter);
  }, [leads, leadFilter]);

  // Danh sách Kho VIN sau khi lọc theo từ khóa (Màu xe, Dòng xe, Đuôi số VIN)
  const filteredInventory = useMemo(() => {
    const normQuery = normalizeViText(debouncedVinQuery);
    if (!normQuery) return inventory;
    return inventory.filter((car) => {
      const haystack = normalizeViText(
        `${car.vin} ${car.model_name ?? ''} ${car.variant_name ?? ''} ${car.color}`
      );
      return haystack.includes(normQuery);
    });
  }, [inventory, debouncedVinQuery]);

  const handleToggleLeadChip = (target: LeadFilterType) => {
    // Cho phép chạm lại vào chip đang chọn để bỏ chọn và quay về 'ALL'
    setLeadFilter((prev) => (prev === target ? 'ALL' : target));
  };

  // Chọn ảnh Bằng lái xe từ thư viện
  const handlePickLicensePhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setLicenseUri(result.assets[0].uri);
    }
  };

  // Chụp ảnh Bằng lái xe bằng Camera
  const handleTakeLicensePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      showModal({
        type: 'error',
        title: 'Cần cấp quyền Camera',
        message: 'Vui lòng cấp quyền Camera để chụp ảnh bằng lái xe của khách hàng.',
      });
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
      showModal({
        type: 'error',
        title: 'Chưa chọn khách hàng',
        message: 'Vui lòng chạm chọn một khách hàng tiềm năng (Lead) trong danh sách!',
      });
      return;
    }
    if (!licenseUri) {
      showModal({
        type: 'error',
        title: 'Bắt buộc theo CSDL',
        message:
          'Vui lòng chụp hoặc đính kèm ảnh Bằng lái xe hợp lệ (license_image_url) trước khi đặt lịch lái thử!',
      });
      return;
    }

    setSubmittingTD(true);
    try {
      const testDriveCar =
        inventory.find((v) => v.status === 'TEST_DRIVE') || inventory[0];
      const created = await salesService.createTestDrive({
        lead_id: selectedLead.lead_id,
        customer_id: selectedLead.customer_id || 'cust-temp',
        vehicle_inventory_id: testDriveCar.vin,
        sales_staff_id: 'sales-uuid-01',
        appointment_date: appointmentDate,
        license_image_url: licenseUri,
        feedback_notes: `Khách ${selectedLead.customer_name} đăng ký lái thử ngoài showroom`,
      });
      await loadSalesData(false);

      showModal({
        type: 'success',
        title: 'Đặt lịch lái thử thành công',
        message:
          'Lịch hẹn đã được ghi nhận và trạng thái khách hàng chuyển sang TEST_DRIVEN.',
        receipt: {
          code: created.appointment_id.toUpperCase(),
          badgeText: 'SCHEDULED',
          primaryLabel: 'Khách hàng lái thử',
          primaryValue: `${selectedLead.customer_name} • ${
            selectedLead.customer_phone ?? ''
          }`,
          rows: [
            { label: 'Xe lái thử (VIN)', value: testDriveCar.vin },
            {
              label: 'Dòng xe',
              value: `${testDriveCar.model_name ?? ''} ${
                testDriveCar.variant_name ?? ''
              }`.trim(),
            },
            { label: 'Thời gian hẹn', value: appointmentDate, highlight: true },
            { label: 'Bằng lái đính kèm', value: 'Đã xác thực (1 ảnh)' },
          ],
        },
      });
    } catch {
      showModal({
        type: 'error',
        title: 'Lỗi đặt lịch lái thử',
        message: 'Không thể tạo lịch hẹn lái thử lúc này.',
      });
    } finally {
      setSubmittingTD(false);
    }
  };

  // Xử lý Giữ VIN & Tình huống 1 (Tranh chấp giữ xe đồng thời)
  const handleHoldVin = async (car: VehicleInventoryItem, simulateConflict = false) => {
    if (!selectedLead) {
      showModal({
        type: 'error',
        title: 'Chưa chọn khách hàng',
        message: 'Vui lòng chọn khách hàng trước khi thực hiện khóa giữ VIN.',
      });
      return;
    }
    try {
      const result = await salesService.reserveVin(
        car.vin,
        selectedLead.lead_id,
        simulateConflict
      );
      await loadSalesData(false);

      if (result.conflictSuggestion) {
        const alt = result.conflictSuggestion;
        const altPrice = alt.listed_price ?? 0;
        showModal({
          type: 'confirm',
          title: 'Cảnh báo trùng VIN (Tình huống 1)',
          message: `Chiếc xe ${car.vin} (${car.color}) vừa được Tư vấn viên khác khóa giữ thành công cách đây vài giây!\n\nHệ thống tự động tìm thấy xe cùng phiên bản đang về kho. Bạn có muốn giữ chỗ trước (PRE_ORDER_INCOMING) cho khách ${selectedLead.customer_name} không?`,
          receipt: {
            code: alt.vin,
            badgeText: 'INCOMING • ĐỀ XUẤT',
            primaryLabel: 'Phiên bản thay thế tương đương',
            primaryValue: `${alt.model_name ?? 'Mekong'} • ${
              alt.variant_name ?? 'Tiêu chuẩn'
            }`,
            rows: [
              { label: 'Màu sắc', value: alt.color ?? 'Tiêu chuẩn' },
              { label: 'Vị trí hiện tại', value: alt.location ?? 'Đang vận chuyển' },
              {
                label: 'Giá niêm yết',
                value: `${altPrice.toLocaleString('vi-VN')} đ`,
                highlight: true,
              },
            ],
          },
          actions: [
            { label: 'Đóng', variant: 'secondary' },
            {
              label: 'Giữ xe đang về ngay',
              variant: 'primary',
              onPress: () => handleHoldVin(alt, false),
            },
          ],
        });
        return;
      }

      if (result.reservation) {
        showModal({
          type: 'success',
          title: 'Đã khóa giữ VIN thành công',
          message: 'Số khung đã được tạm khóa trên toàn hệ thống đại lý 3S.',
          receipt: {
            code: result.reservation.reservation_id.toUpperCase(),
            badgeText: result.reservation.hold_type,
            primaryLabel: 'Khách hàng đứng tên giữ xe',
            primaryValue: `${selectedLead.customer_name} (${
              selectedLead.customer_phone ?? ''
            })`,
            rows: [
              { label: 'Số khung (VIN)', value: result.reservation.vin, highlight: true },
              {
                label: 'Mẫu xe',
                value: `${car.model_name ?? 'Mekong'} • ${car.color}`,
              },
              { label: 'Trạng thái cọc', value: result.reservation.status },
              { label: 'Thời hạn hiệu lực', value: result.reservation.expires_at },
            ],
          },
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể giữ VIN lúc này.';
      showModal({
        type: 'error',
        title: 'Lỗi khóa giữ VIN',
        message: msg,
      });
    }
  };

  // Tính toán Báo giá nhanh lăn bánh (Bảng sales_quotations)
  const basePrice = selectedVariantCar?.listed_price ?? 0;
  const discountAmount = Number(discountInput) || 0;
  const registrationFee = Math.round(basePrice * 0.1);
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

      showModal({
        type: 'success',
        title: requiresManagerApproval
          ? 'Đã trình Trưởng phòng duyệt'
          : 'Tạo Báo giá nhanh thành công',
        message: requiresManagerApproval
          ? 'Mức chiết khấu vượt hạn mức 20 triệu VNĐ nên phiếu đã chuyển sang trạng thái PENDING chờ SALES_MANAGER phê duyệt.'
          : 'Phiếu báo giá lăn bánh nằm trong hạn mức tự quyết và đã được phê duyệt tự động.',
        receipt: {
          code: created.quotation_id ?? 'QT-2026',
          badgeText: approvalStatus,
          primaryLabel: 'Khách hàng nhận báo giá',
          primaryValue: `${selectedLead.customer_name} • ${selectedLead.ai_classification}`,
          rows: [
            {
              label: 'Phiên bản xe',
              value: `${selectedVariantCar.model_name ?? ''} ${
                selectedVariantCar.variant_name ?? ''
              }`.trim(),
            },
            {
              label: 'Giá niêm yết',
              value: `${basePrice.toLocaleString('vi-VN')} đ`,
            },
            {
              label: 'Chiết khấu áp dụng',
              value: `- ${discountAmount.toLocaleString('vi-VN')} đ`,
            },
            {
              label: 'Thuế trước bạ (10%) + Biển + BH',
              value: `${(registrationFee + insuranceFee + PLATE_FEE).toLocaleString('vi-VN')} đ`,
            },
            {
              label: 'TỔNG GIÁ LĂN BÁNH',
              value: `${totalRollingPrice.toLocaleString('vi-VN')} đ`,
              highlight: true,
            },
          ],
        },
      });
    } catch {
      showModal({
        type: 'error',
        title: 'Lỗi tạo báo giá',
        message: 'Không thể khởi tạo phiếu báo giá lúc này.',
      });
    } finally {
      setSubmittingQuote(false);
    }
  };

  const handleConfirmLogout = () => {
    showModal({
      type: 'confirm',
      title: 'Đăng xuất phiên Tư vấn viên?',
      message: 'Bạn có chắc chắn muốn đăng xuất khỏi phân hệ Tư vấn bán hàng?',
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

  const renderAIBadge = (cls: AIClassification, score: number) => {
    if (cls === 'HOT') {
      return (
        <View style={[styles.aiBadge, { backgroundColor: COLORS.errorSoft }]}>
          <Text style={[styles.aiBadgeText, { color: COLORS.error }]}>
            🔥 HOT • {score}đ
          </Text>
        </View>
      );
    }
    if (cls === 'WARM') {
      return (
        <View style={[styles.aiBadge, { backgroundColor: COLORS.warningSoft }]}>
          <Text style={[styles.aiBadgeText, { color: COLORS.warningBright }]}>
            ⚡ WARM • {score}đ
          </Text>
        </View>
      );
    }
    return (
      <View style={[styles.aiBadge, { backgroundColor: COLORS.infoBg }]}>
        <Text style={[styles.aiBadgeText, { color: COLORS.info }]}>
          ❄️ COLD • {score}đ
        </Text>
      </View>
    );
  };

  const leadChips: { key: LeadFilterType; label: string }[] = [
    { key: 'ALL', label: `Tất cả (${leads.length})` },
    { key: 'HOT', label: `🔥 HOT (${countHot})` },
    { key: 'WARM', label: `⚡ WARM (${countWarm})` },
    { key: 'COLD', label: `❄️ COLD (${countCold})` },
  ];

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.brandText}>MekongAuto <Text style={styles.brandAccent}>3S</Text></Text>
          <Text style={styles.roleBadge}>CAR SALES STAFF • TƯ VẤN BÁN HÀNG</Text>
        </View>
        <TouchableOpacity style={styles.logoutBtn} onPress={handleConfirmLogout}>
          <Ionicons name="log-out-outline" size={15} color={COLORS.text} />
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
          <Text
            style={[styles.tabText, activeTab === 'INVENTORY' && styles.tabTextActive]}
          >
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
        <ActivityIndicator size="large" color={COLORS.brand600} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[COLORS.brand600, COLORS.ink]}
              tintColor={COLORS.brand600}
              title="Đang đồng bộ danh sách Lead AI & Kho VIN..."
              titleColor={COLORS.muted}
            />
          }
        >
          {/* ========================================================= */}
          {/* TAB 1: DANH SÁCH LEAD CHẤM ĐIỂM AI & ĐẶT LỊCH LÁI THỬ     */}
          {/* ========================================================= */}
          {activeTab === 'LEADS' && (
            <>
              <View style={[styles.card, SHADOWS.card]}>
                <Text style={styles.eyebrow}>AI LEAD SCORING</Text>
                <Text style={styles.sectionTitle}>
                  Khách tiềm năng được giao
                </Text>
                <Text style={styles.subHint}>
                  Lọc nhanh theo mức độ ưu tiên AI (chạm lại để bỏ lọc):
                </Text>

                {/* THANH CHIP LỌC NHANH HOT / WARM / COLD */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipFilterRow}
                >
                  {leadChips.map((chip) => {
                    const isActive = leadFilter === chip.key;
                    return (
                      <TouchableOpacity
                        key={chip.key}
                        style={[
                          styles.filterChip,
                          isActive && styles.filterChipActive,
                        ]}
                        onPress={() => handleToggleLeadChip(chip.key)}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            isActive && styles.filterChipTextActive,
                          ]}
                        >
                          {chip.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {filteredLeads.length === 0 ? (
                  <View style={styles.emptyStateBox}>
                    <Ionicons
                      name="people-outline"
                      size={34}
                      color={COLORS.placeholder}
                    />
                    <Text style={styles.emptyStateTitle}>
                      Không có khách hàng trong nhóm {leadFilter}
                    </Text>
                    <Text style={styles.emptyStateSub}>
                      Hãy chạm nút bên dưới để hiển thị lại toàn bộ danh sách Lead.
                    </Text>
                    <TouchableOpacity
                      style={styles.resetFilterBtn}
                      onPress={() => setLeadFilter('ALL')}
                    >
                      <Text style={styles.resetFilterBtnText}>Xem tất cả Lead</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  filteredLeads.map((lead) => {
                    const isSelected = selectedLead?.lead_id === lead.lead_id;
                    return (
                      <TouchableOpacity
                        key={lead.lead_id}
                        style={[
                          styles.leadItem,
                          isSelected && styles.leadItemSelected,
                        ]}
                        onPress={() => setSelectedLead(lead)}
                      >
                        <View style={styles.leadTopRow}>
                          <Text style={styles.leadName}>{lead.customer_name}</Text>
                          {renderAIBadge(lead.ai_classification, lead.ai_score)}
                        </View>
                        <Text style={styles.leadCar}>{lead.interested_model_name}</Text>
                        <View style={styles.leadMetaRow}>
                          <Text style={styles.leadMeta}>📞 {lead.customer_phone}</Text>
                          <Text style={styles.leadStatusTag}>
                            Trạng thái: {lead.lead_status}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>

              {selectedLead && (
                <View style={[styles.card, SHADOWS.card]}>
                  <Text style={styles.eyebrow}>ĐẶT LỊCH LÁI THỬ</Text>
                  <Text style={styles.sectionTitle}>
                    Đặt lịch lái thử cho: {selectedLead.customer_name}
                  </Text>

                  <Text style={styles.fieldLabel}>
                    Thời gian hẹn lái thử (appointment_date)
                  </Text>
                  <TextInput
                    style={styles.inputBox}
                    value={appointmentDate}
                    onChangeText={setAppointmentDate}
                  />

                  <Text style={styles.fieldLabel}>
                    Ảnh bằng lái xe hợp lệ (license_image_url) *
                  </Text>
                  <View style={styles.photoRow}>
                    <TouchableOpacity
                      style={styles.photoBtn}
                      onPress={handleTakeLicensePhoto}
                    >
                      <Ionicons name="camera-outline" size={15} color={COLORS.white} />
                      <Text style={styles.photoBtnText}>Chụp bằng lái</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.photoBtnOutline}
                      onPress={handlePickLicensePhoto}
                    >
                      <Ionicons name="images-outline" size={15} color={COLORS.text} />
                      <Text style={styles.photoBtnOutlineText}>Chọn ảnh mẫu</Text>
                    </TouchableOpacity>
                  </View>

                  {licenseUri && (
                    <TouchableOpacity
                      activeOpacity={0.88}
                      style={styles.licensePreviewWrap}
                      onPress={() => setLicenseViewerVisible(true)}
                    >
                      <Image
                        source={{ uri: licenseUri }}
                        style={styles.licensePreview}
                      />
                      <View style={styles.licenseOverlayBadge}>
                        <Ionicons name="expand-outline" size={14} color={COLORS.white} />
                        <Text style={styles.licenseOverlayText}>
                          Chạm để phóng to kiểm tra GPLX
                        </Text>
                      </View>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={handleScheduleTestDrive}
                    disabled={submittingTD}
                  >
                    {submittingTD ? (
                      <ActivityIndicator color={COLORS.white} />
                    ) : (
                      <>
                        <Text style={styles.primaryBtnText}>Xác nhận Lịch Lái Thử</Text>
                        <Ionicons name="arrow-forward" size={16} color={COLORS.white} />
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </>
          )}

          {/* ========================================================= */}
          {/* TAB 2: TRA CỨU KHO XE THEO VIN & KHÓA GIỮ XE              */}
          {/* ========================================================= */}
          {activeTab === 'INVENTORY' && (
            <View style={[styles.card, SHADOWS.card]}>
              <Text style={styles.eyebrow}>KHO XE • VIN INVENTORY</Text>
              <Text style={styles.sectionTitle}>Tồn kho theo số khung (VIN)</Text>
              <Text style={styles.subHint}>
                Đang thao tác giữ xe cho khách:{' '}
                <Text style={{ fontFamily: FONTS.bold, fontWeight: '800', color: COLORS.brand600 }}>
                  {selectedLead?.customer_name}
                </Text>
              </Text>

              {/* Ô TÌM KIẾM NHANH KHO VIN (DEBOUNCE 250MS, KHÔNG DẤU) */}
              <View style={styles.searchBarWrap}>
                <Ionicons name="search-outline" size={18} color={COLORS.muted} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Tìm theo màu xe (đỏ, trắng), dòng xe hoặc đuôi VIN..."
                  placeholderTextColor={COLORS.placeholder}
                  value={vinSearchInput}
                  onChangeText={setVinSearchInput}
                  autoCapitalize="none"
                />
                {vinSearchInput.length > 0 && (
                  <TouchableOpacity
                    onPress={() => {
                      setVinSearchInput('');
                      setDebouncedVinQuery('');
                    }}
                    hitSlop={10}
                  >
                    <Ionicons
                      name="close-circle"
                      size={18}
                      color={COLORS.muted}
                    />
                  </TouchableOpacity>
                )}
              </View>

              {filteredInventory.length === 0 ? (
                <View style={styles.emptyStateBox}>
                  <Ionicons
                    name="car-sport-outline"
                    size={36}
                    color={COLORS.placeholder}
                  />
                  <Text style={styles.emptyStateTitle}>
                    Không tìm thấy xe khớp với &ldquo;{vinSearchInput}&rdquo;
                  </Text>
                  <Text style={styles.emptyStateSub}>
                    Thử tìm bằng từ khóa khác (VD: &ldquo;Raptor&rdquo;, &ldquo;do&rdquo;, &ldquo;RED1&rdquo;, &ldquo;Hybrid&rdquo;).
                  </Text>
                  <TouchableOpacity
                    style={styles.resetFilterBtn}
                    onPress={() => {
                      setVinSearchInput('');
                      setDebouncedVinQuery('');
                    }}
                  >
                    <Text style={styles.resetFilterBtnText}>Xoá bộ lọc tìm kiếm</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                filteredInventory.map((car) => {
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
                              ? { backgroundColor: COLORS.errorSoft }
                              : isIncoming
                              ? { backgroundColor: COLORS.warningSoft }
                              : { backgroundColor: COLORS.successSoft },
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusPillText,
                              isHeld
                                ? { color: COLORS.error }
                                : isIncoming
                                ? { color: COLORS.warning }
                                : { color: COLORS.success },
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
                        Giá niêm yết: {(car.listed_price ?? 0).toLocaleString('vi-VN')} đ
                      </Text>

                      {!isHeld && car.status !== 'TEST_DRIVE' && (
                        <View style={styles.holdBtnRow}>
                          <TouchableOpacity
                            style={styles.holdBtn}
                            onPress={() => handleHoldVin(car, false)}
                          >
                            <Ionicons name="lock-closed" size={14} color={COLORS.white} />
                            <Text style={styles.holdBtnText}>
                              {isIncoming ? 'Giữ xe đang về' : 'Khóa giữ VIN'}
                            </Text>
                          </TouchableOpacity>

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
                })
              )}
            </View>
          )}

          {/* ========================================================= */}
          {/* TAB 3: BÁO GIÁ NHANH LĂN BÁNH                             */}
          {/* ========================================================= */}
          {activeTab === 'QUOTE' && (
            <View style={[styles.card, SHADOWS.card]}>
              <Text style={styles.eyebrow}>SALES QUOTATION</Text>
              <Text style={styles.sectionTitle}>Tính Báo giá nhanh lăn bánh</Text>
              <Text style={styles.subHint}>
                Khách hàng: {selectedLead?.customer_name} (
                {selectedLead?.ai_classification})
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
                      selectedVariantCar?.vin === car.vin && { color: COLORS.white },
                    ]}
                  >
                    {car.model_name} - {car.variant_name} (
                    {(car.listed_price ?? 0).toLocaleString('vi-VN')}đ)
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
                  <Ionicons name="warning" size={15} color={COLORS.warning} />
                  <Text style={styles.warningText}>
                    Mức giảm giá vượt hạn mức 20 triệu VNĐ! Hệ thống sẽ tự động gắn cờ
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

              <View style={styles.quoteSummary}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Giá niêm yết (base_price):</Text>
                  <Text style={styles.summaryVal}>
                    {basePrice.toLocaleString('vi-VN')} đ
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Chiết khấu (discount_amount):</Text>
                  <Text style={[styles.summaryVal, { color: COLORS.error }]}>
                    - {discountAmount.toLocaleString('vi-VN')} đ
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Thuế trước bạ tạm tính (10%):</Text>
                  <Text style={styles.summaryVal}>
                    {registrationFee.toLocaleString('vi-VN')} đ
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>
                    Bảo hiểm + Phí đăng ký biển số:
                  </Text>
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
                {submittingQuote ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <>
                    <Text style={styles.primaryBtnText}>
                      {requiresManagerApproval
                        ? 'Gửi Yêu cầu Duyệt Chiết Khấu'
                        : 'Xuất Báo Giá Nhanh Cho Khách'}
                    </Text>
                    <Ionicons name="arrow-forward" size={16} color={COLORS.white} />
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}

      {/* TRÌNH XEM ẢNH BẰNG LÁI XE TOÀN MÀN HÌNH */}
      <ImageViewer
        visible={licenseViewerVisible}
        images={licenseUri ? [licenseUri] : []}
        title={`Giấy phép lái xe • ${selectedLead?.customer_name ?? ''}`}
        onClose={() => setLicenseViewerVisible(false)}
      />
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
    color: COLORS.warning,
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

  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.mist,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  tabItemActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  tabText: { fontFamily: FONTS.semibold, fontSize: 12, fontWeight: '700', color: COLORS.muted },
  tabTextActive: { color: COLORS.white },

  scrollContent: { padding: SPACING.lg, paddingBottom: 40 },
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
    marginBottom: 4,
  },
  subHint: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.muted, marginBottom: SPACING.sm },

  chipFilterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: SPACING.md,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  filterChipActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  filterChipText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.muted,
  },
  filterChipTextActive: {
    color: COLORS.white,
  },

  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 14,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },

  emptyStateBox: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 16,
    backgroundColor: COLORS.mist,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    marginTop: 4,
  },
  emptyStateTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 10,
    textAlign: 'center',
  },
  emptyStateSub: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  resetFilterBtn: {
    marginTop: 12,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  resetFilterBtnText: {
    fontFamily: FONTS.semibold,
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },

  leadItem: {
    padding: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    marginBottom: 10,
    backgroundColor: COLORS.mist,
  },
  leadItemSelected: {
    borderColor: COLORS.brand200,
    backgroundColor: COLORS.brand50,
  },
  leadTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  leadName: { fontFamily: FONTS.bold, fontSize: 15, fontWeight: '800', color: COLORS.text },
  aiBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: RADIUS.pill },
  aiBadgeText: { fontFamily: FONTS.bold, fontSize: 11, fontWeight: '800' },
  leadCar: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.brand600,
    marginTop: 4,
  },
  leadMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  leadMeta: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.muted },
  leadStatusTag: { fontFamily: FONTS.semibold, fontSize: 11, fontWeight: '700', color: COLORS.muted },

  fieldLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 12,
    marginBottom: 6,
  },
  inputBox: {
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    height: 46,
    fontFamily: FONTS.regular,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  photoRow: { flexDirection: 'row', gap: 10 },
  photoBtn: {
    flex: 1,
    height: 44,
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  photoBtnText: { fontFamily: FONTS.semibold, color: COLORS.white, fontSize: 12, fontWeight: '700' },
  photoBtnOutline: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  photoBtnOutlineText: { fontFamily: FONTS.semibold, color: COLORS.text, fontSize: 12, fontWeight: '700' },

  licensePreviewWrap: {
    marginTop: 10,
    position: 'relative',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  licensePreview: {
    width: '100%',
    height: 150,
  },
  licenseOverlayBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(10,12,16,0.72)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  licenseOverlayText: {
    fontFamily: FONTS.semibold,
    color: COLORS.white,
    fontSize: 11,
    fontWeight: '700',
  },

  primaryBtn: {
    marginTop: 18,
    height: 50,
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  primaryBtnText: { fontFamily: FONTS.semibold, color: COLORS.white, fontSize: 14, fontWeight: '700' },

  vinCard: {
    padding: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    marginBottom: 12,
    backgroundColor: COLORS.mist,
  },
  vinCode: { fontFamily: FONTS.bold, fontSize: 14, fontWeight: '800', color: COLORS.text },
  statusPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: RADIUS.pill },
  statusPillText: { fontFamily: FONTS.bold, fontSize: 11, fontWeight: '800' },
  carTitle: {
    fontFamily: FONTS.semibold,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.brand600,
    marginTop: 6,
  },
  carMeta: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.muted, marginTop: 2 },
  carPrice: { fontFamily: FONTS.bold, fontSize: 13, fontWeight: '800', color: COLORS.text, marginTop: 6 },
  holdBtnRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  holdBtn: {
    flex: 1,
    height: 42,
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  holdBtnText: { fontFamily: FONTS.semibold, color: COLORS.white, fontSize: 12, fontWeight: '700' },
  conflictBtn: {
    flex: 1,
    height: 42,
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: COLORS.errorBright,
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  conflictBtnText: { fontFamily: FONTS.bold, color: COLORS.error, fontSize: 12, fontWeight: '800' },

  variantSelectBtn: {
    padding: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    marginBottom: 6,
    backgroundColor: COLORS.mist,
  },
  variantSelectBtnActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  variantSelectText: { fontFamily: FONTS.semibold, fontSize: 12, fontWeight: '700', color: COLORS.text },

  warningBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.warningSoft,
    borderWidth: 1,
    borderColor: COLORS.warningBg,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  warningText: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.warning,
    fontWeight: '600',
    lineHeight: 16,
  },

  quoteSummary: {
    marginTop: 16,
    padding: 14,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  summaryLabel: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.muted },
  summaryVal: { fontFamily: FONTS.semibold, fontSize: 12, fontWeight: '700', color: COLORS.text },
  summaryTotalRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  totalLabel: { fontFamily: FONTS.bold, fontSize: 14, fontWeight: '800', color: COLORS.text },
  totalVal: { fontFamily: FONTS.bold, fontSize: 16, fontWeight: '800', color: COLORS.brand600 },
});