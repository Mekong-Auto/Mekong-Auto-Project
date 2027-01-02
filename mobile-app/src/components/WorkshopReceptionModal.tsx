import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';

import {
  WorkshopHttpError,
  workshopIntakeService,
  type WorkshopJobCard,
  type WorkshopReceptionDetail,
} from '../services/workshopIntakeService';
import { FUEL_LEVELS, fuelLabel, receptionItemTypeLabel, receptionStatusLabel } from '../utils/workshopDisplay';
import { MotionPressable } from './MotionPrimitives';
import { RoleSkeletonCard } from './RoleSkeletonCard';
import { useThemedColors, useThemedStyles, type ThemedColors } from '../theme/RoleThemeContext';
import { FONTS, RADIUS, SPACING, TYPOGRAPHY, type RoleThemePalette } from '../theme/tokens';

const EXTERIOR_ZONES = ['Cản trước', 'Cản sau', 'Sườn trái', 'Sườn phải', 'Mâm & Lốp', 'Kính & Đèn'];

export function WorkshopReceptionModal({
  receptionId,
  defaultCustomerName,
  defaultOdometer,
  minOdometer,
  onClose,
  onUpdated,
  onJobCardCreated,
}: {
  receptionId: string;
  defaultCustomerName?: string;
  defaultOdometer?: number;
  minOdometer?: number;
  onClose: () => void;
  onUpdated: (detail: WorkshopReceptionDetail) => void;
  onJobCardCreated: (card: WorkshopJobCard, receptionCode: string) => void;
}) {
  const COLORS = useThemedColors();
  const styles = useThemedStyles(createStyles);
  const effectiveMinOdometer =
    minOdometer != null || defaultOdometer != null
      ? Math.max(minOdometer ?? 0, defaultOdometer ?? 0)
      : undefined;
  const [detail, setDetail] = useState<WorkshopReceptionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadCount, setReloadCount] = useState(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');

  const [newItemName, setNewItemName] = useState('');
  const [handedOverBy, setHandedOverBy] = useState(defaultCustomerName ?? '');
  const [odometerInput, setOdometerInput] = useState(
    effectiveMinOdometer != null ? String(effectiveMinOdometer) : '',
  );
  const [fuelValue, setFuelValue] = useState('HALF');
  const [checklist, setChecklist] = useState<string[]>(['Cản trước']);
  const [interiorNote, setInteriorNote] = useState('');
  const [damageNote, setDamageNote] = useState('');
  const [preliminarySymptoms, setPreliminarySymptoms] = useState('');
  const [safetyWarning, setSafetyWarning] = useState(false);
  const [safetyNote, setSafetyNote] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [modalVisible, setModalVisible] = useState(true);
  const pendingCreatedRef = useRef<{ card: WorkshopJobCard; receptionCode: string } | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushPendingCreated = useCallback(() => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    const pending = pendingCreatedRef.current;
    if (!pending) return;
    pendingCreatedRef.current = null;
    onJobCardCreated(pending.card, pending.receptionCode);
  }, [onJobCardCreated]);

  useEffect(() => () => {
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
  }, []);

  const reloadDetail = useCallback(() => {
    setLoading(true);
    setError('');
    setReloadCount((current) => current + 1);
  }, []);

  useEffect(() => {
    let active = true;
    void workshopIntakeService.getReception(receptionId)
      .then((loaded) => {
        if (!active) return;
        setDetail(loaded);
        onUpdated(loaded);
        if (loaded.handedOverBy) setHandedOverBy(loaded.handedOverBy);
        if (loaded.odometerAtReception != null) setOdometerInput(String(loaded.odometerAtReception));
        if (loaded.fuelLevel) setFuelValue(loaded.fuelLevel);
        if (loaded.exteriorChecklist?.length) setChecklist(loaded.exteriorChecklist);
        if (loaded.interiorNote) setInteriorNote(loaded.interiorNote);
        if (loaded.additionalDamageNote) setDamageNote(loaded.additionalDamageNote);
        if (loaded.preliminarySymptoms) {
          setPreliminarySymptoms(loaded.preliminarySymptoms);
        } else {
          const itemSummary = (loaded.items ?? [])
            .filter((item) => item.approvalStatus !== 'CANCELLED')
            .map((item) => item.description?.trim() || item.name?.trim())
            .filter(Boolean)
            .join('; ');
          if (itemSummary) setPreliminarySymptoms(itemSummary);
        }
        if (loaded.safetyWarningFlag) setSafetyWarning(true);
        if (loaded.safetyNote) setSafetyNote(loaded.safetyNote);
        if (loaded.customerAcknowledged) setAcknowledged(true);
      })
      .catch((reason) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : 'Không tải được chi tiết phiếu tiếp nhận.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [onUpdated, receptionId, reloadCount]);

  const runAction = async (key: string, fn: () => Promise<WorkshopReceptionDetail>) => {
    if (busyAction) return;
    setBusyAction(key);
    setError('');
    try {
      const updated = await fn();
      setDetail(updated);
      onUpdated(updated);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Thao tác chưa hoàn tất. Vui lòng thử lại.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleZone = (zone: string) => {
    setChecklist((prev) =>
      prev.includes(zone) ? prev.filter((item) => item !== zone) : [...prev, zone],
    );
  };

  const handlePickReceptionPhoto = async (camera: boolean) => {
    if (busyAction || !detail) return;
    setBusyAction('photo');
    setError('');
    try {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        setError('Vui lòng cấp quyền Camera để chụp ảnh tiếp nhận.');
        return;
      }
      const result = camera
        ? await ImagePicker.launchCameraAsync({ quality: 0.5, allowsEditing: false })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.5,
            preferredAssetRepresentationMode:
              ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
          });
      if (result.canceled || !result.assets[0]) return;
      const uploaded = await workshopIntakeService.uploadReceptionPhoto(detail.id, result.assets[0]);
      setDetail((current) => {
        if (!current) return current;
        const prev = current.photos ?? [];
        const seen = new Set(prev.map((photo) => photo.id));
        const nextPhotos = [...prev, ...uploaded.filter((photo) => !seen.has(photo.id))];
        return { ...current, photos: nextPhotos };
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể tải ảnh lên phiếu tiếp nhận.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFinalize = async () => {
    if (!detail || busyAction) return;
    const odometer = Number(odometerInput.trim());
    if (!/^\d+$/.test(odometerInput.trim()) || !Number.isSafeInteger(odometer)) {
      setError('Vui lòng nhập số ODO tiếp nhận là số nguyên không âm.');
      return;
    }
    if (effectiveMinOdometer != null && odometer < effectiveMinOdometer) {
      setError(
        `Số km tiếp nhận (${odometer.toLocaleString('vi-VN')} km) không được nhỏ hơn số km tối thiểu hợp lệ ${effectiveMinOdometer.toLocaleString('vi-VN')} km.`,
      );
      return;
    }
    await runAction('receive', async () => {
      const symptomText = preliminarySymptoms.trim()
        || (detail.items ?? [])
          .filter((item) => item.approvalStatus !== 'CANCELLED')
          .map((item) => item.description?.trim() || item.name?.trim())
          .filter(Boolean)
          .join('; ')
        || 'Kiểm tra tổng quát theo yêu cầu khách hàng';
      try {
        await workshopIntakeService.updateReceptionPreliminaryDiagnosis(detail.id, {
          symptoms: symptomText,
          ...(damageNote.trim() ? { findings: damageNote.trim() } : {}),
        });
      } catch (reason) {
        if (!(reason instanceof WorkshopHttpError && reason.status === 404)) {
          throw reason;
        }
      }
      return workshopIntakeService.finalizeReception(detail.id, {
        handedOverBy,
        odometerAtReception: odometer,
        fuelLevel: fuelValue,
        exteriorChecklist: checklist,
        interiorNote,
        additionalDamageNote: damageNote,
        safetyWarningFlag: safetyWarning,
        safetyNote,
        customerAcknowledged: acknowledged,
      });
    });
  };

  const handleCreateJobCard = async () => {
    if (!detail || busyAction) return;
    setBusyAction('jobcard');
    setError('');
    try {
      const card = await workshopIntakeService.createJobCardFromReception(detail.id);
      if (Platform.OS === 'ios') {
        pendingCreatedRef.current = { card, receptionCode: detail.receptionCode };
        setModalVisible(false);
        dismissTimerRef.current = setTimeout(flushPendingCreated, 700);
        return;
      }
      onJobCardCreated(card, detail.receptionCode);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa lập được Lệnh sửa chữa từ phiếu này.');
    } finally {
      setBusyAction(null);
    }
  };

  const isChecking = detail?.status === 'CHECKING';
  const isWaiting = detail?.status === 'WAITING';
  const isReceived = detail?.status === 'RECEIVED';
  const isOpen = isChecking || isWaiting;
  const activeItems = (detail?.items ?? []).filter((item) => item.approvalStatus !== 'CANCELLED');
  const photos = detail?.photos ?? [];

  return (
    <Modal
      visible={modalVisible}
      animationType="slide"
      onDismiss={Platform.OS === 'ios' ? flushPendingCreated : undefined}
      onRequestClose={busyAction ? undefined : onClose}
    >
      <SafeAreaView style={styles.screen} accessibilityViewIsModal>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng phiếu tiếp nhận"
            disabled={busyAction !== null}
            onPress={onClose}
            style={styles.iconButton}
          >
            <Ionicons name="close" size={23} color={COLORS.ink} />
          </Pressable>
          <View style={styles.headerText}>
            <Text accessibilityRole="header" style={styles.title}>
              {detail?.receptionCode ?? 'Phiếu tiếp nhận'}
            </Text>
            <Text style={styles.secondary}>
              {detail ? `${receptionStatusLabel(detail.status)} · VIN ${detail.vin}` : 'Đang tải…'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tải lại phiếu tiếp nhận"
            disabled={loading || busyAction !== null}
            onPress={reloadDetail}
            style={styles.iconButton}
          >
            <Ionicons name="refresh" size={19} color={COLORS.peacockDark} />
          </Pressable>
        </View>

        <KeyboardAvoidingView
          style={styles.fill}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {loading && !detail ? (
              <RoleSkeletonCard variant="card" count={2} label="Đang tải biên bản tiếp nhận" />
            ) : detail ? (
              <>
                {error !== '' && (
                  <View style={styles.errorBox} accessibilityRole="alert" accessibilityLiveRegion="polite">
                    <Ionicons name="alert-circle-outline" size={16} color={COLORS.error} />
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                )}

                {isWaiting && (
                  <View style={styles.panel}>
                    <Text style={styles.sectionTitle}>Phiếu đang chờ khoang trống</Text>
                    <Text style={styles.helper}>
                      Bổ sung hạng mục yêu cầu hoặc ảnh hiện trạng, sau đó bấm Bắt đầu kiểm tra xe ở thanh phía dưới khi có khoang trống.
                    </Text>
                  </View>
                )}

                <View style={styles.panel}>
                  <Text style={styles.sectionTitle}>Hạng mục yêu cầu ({activeItems.length})</Text>
                  {activeItems.length === 0 ? (
                    <Text style={styles.helper}>
                      Chưa có hạng mục dịch vụ. Cần thêm ít nhất 1 hạng mục trước khi chốt bàn giao.
                    </Text>
                  ) : (
                    activeItems.map((item) => (
                      <View key={item.id} style={styles.listRow}>
                        <Text style={styles.itemTitle}>{item.name}</Text>
                        <Text style={styles.helper}>{receptionItemTypeLabel(item.itemType)}</Text>
                      </View>
                    ))
                  )}
                  {isOpen && (
                    <View style={styles.addRow}>
                      <TextInput
                        style={[styles.input, styles.fill]}
                        accessibilityLabel="Tên hạng mục cần kiểm tra"
                        placeholder="VD: Kiểm tra tổng quát / Bảo dưỡng 10k km"
                        placeholderTextColor={COLORS.placeholder}
                        value={newItemName}
                        onChangeText={setNewItemName}
                        editable={busyAction === null}
                      />
                      <TouchableOpacity
                        style={styles.smallPrimaryBtn}
                        disabled={busyAction !== null || !newItemName.trim()}
                        onPress={async () => {
                          await runAction('add-item', () =>
                            workshopIntakeService.addReceptionItem(detail.id, newItemName, 'DIAGNOSTIC'),
                          );
                          setNewItemName('');
                        }}
                      >
                        {busyAction === 'add-item' ? (
                          <ActivityIndicator size="small" color={COLORS.white} />
                        ) : (
                          <Text style={styles.primaryBtnText}>Thêm</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  )}
                </View>

                <View style={styles.panel}>
                  <Text style={styles.sectionTitle}>Ảnh hiện trạng tiếp nhận ({photos.length}/10)</Text>
                  {isOpen && (
                    <View style={styles.btnRow}>
                      <TouchableOpacity
                        style={styles.secondaryBtn}
                        disabled={busyAction !== null || photos.length >= 10}
                        onPress={() => void handlePickReceptionPhoto(true)}
                      >
                        <Ionicons name="camera-outline" size={16} color={COLORS.peacockDark} />
                        <Text style={styles.secondaryBtnText}>Chụp ảnh</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.secondaryBtn}
                        disabled={busyAction !== null || photos.length >= 10}
                        onPress={() => void handlePickReceptionPhoto(false)}
                      >
                        <Ionicons name="images-outline" size={16} color={COLORS.peacockDark} />
                        <Text style={styles.secondaryBtnText}>Thư viện</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  {busyAction === 'photo' && <ActivityIndicator color={COLORS.ink} />}
                  {photos.length > 0 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoRow}>
                      {photos.map((photo) => (
                        <Image key={photo.id} source={{ uri: photo.url }} style={styles.photoThumb} />
                      ))}
                    </ScrollView>
                  )}
                </View>

                {isChecking && (
                  <View style={styles.panel}>
                    <Text style={styles.sectionTitle}>Chốt biên bản bàn giao xe</Text>

                    <Text style={styles.label}>Người bàn giao xe *</Text>
                    <TextInput
                      style={styles.input}
                      accessibilityLabel="Tên người bàn giao xe"
                      placeholder="Họ tên người trực tiếp giao xe"
                      placeholderTextColor={COLORS.placeholder}
                      value={handedOverBy}
                      onChangeText={setHandedOverBy}
                      editable={busyAction === null}
                    />

                    <Text style={styles.label}>Số ODO lúc tiếp nhận (km) *</Text>
                    <TextInput
                      style={styles.input}
                      accessibilityLabel="Số ODO tiếp nhận"
                      keyboardType="numeric"
                      placeholder={effectiveMinOdometer != null ? `VD: ${effectiveMinOdometer}` : 'VD: 15000'}
                      placeholderTextColor={COLORS.placeholder}
                      value={odometerInput}
                      onChangeText={(text) => setOdometerInput(text.replace(/[^\d]/g, ''))}
                      editable={busyAction === null}
                    />
                    {effectiveMinOdometer != null && (
                      <Text style={styles.helper}>
                        Tối thiểu {effectiveMinOdometer.toLocaleString('vi-VN')} km (theo lịch sử xe / mốc lịch hẹn).
                      </Text>
                    )}

                    <Text style={styles.label}>Mức nhiên liệu *</Text>
                    <View style={styles.chipWrap}>
                      {FUEL_LEVELS.map((level) => {
                        const selected = fuelValue === level.value;
                        return (
                          <TouchableOpacity
                            key={level.value}
                            style={[styles.chip, selected && styles.chipActive]}
                            disabled={busyAction !== null}
                            onPress={() => setFuelValue(level.value)}
                          >
                            <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                              {level.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.label}>Checklist kiểm tra ngoại thất *</Text>
                    <View style={styles.chipWrap}>
                      {EXTERIOR_ZONES.map((zone) => {
                        const selected = checklist.includes(zone);
                        return (
                          <TouchableOpacity
                            key={zone}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: selected }}
                            style={[styles.chip, selected && styles.chipActive]}
                            disabled={busyAction !== null}
                            onPress={() => handleToggleZone(zone)}
                          >
                            <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                              {zone}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.label}>Triệu chứng / Chẩn đoán sơ bộ *</Text>
                    <TextInput
                      style={styles.input}
                      accessibilityLabel="Triệu chứng hoặc chẩn đoán sơ bộ"
                      placeholder="VD: Kiểm tra phanh trước, thay dầu định kỳ..."
                      placeholderTextColor={COLORS.placeholder}
                      value={preliminarySymptoms}
                      onChangeText={setPreliminarySymptoms}
                      editable={busyAction === null}
                    />

                    <Text style={styles.label}>Ghi chú nội thất / vết trầy thêm</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Tùy chọn: tình trạng nội thất, tài sản trên xe..."
                      placeholderTextColor={COLORS.placeholder}
                      value={interiorNote}
                      onChangeText={setInteriorNote}
                      editable={busyAction === null}
                    />
                    <TextInput
                      style={styles.input}
                      placeholder="Tùy chọn: vết xước/móp phát hiện thêm..."
                      placeholderTextColor={COLORS.placeholder}
                      value={damageNote}
                      onChangeText={setDamageNote}
                      editable={busyAction === null}
                    />

                    <TouchableOpacity
                      style={styles.checkRow}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: safetyWarning }}
                      disabled={busyAction !== null}
                      onPress={() => setSafetyWarning((prev) => !prev)}
                    >
                      <Ionicons
                        name={safetyWarning ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={safetyWarning ? COLORS.warning : COLORS.muted}
                      />
                      <Text style={styles.checkLabel}>Có cảnh báo an toàn (phanh, lốp, rò rỉ…)</Text>
                    </TouchableOpacity>
                    {safetyWarning && (
                      <TextInput
                        style={styles.input}
                        placeholder="Ghi rõ đánh giá cảnh báo an toàn *"
                        placeholderTextColor={COLORS.placeholder}
                        value={safetyNote}
                        onChangeText={setSafetyNote}
                        editable={busyAction === null}
                      />
                    )}

                    <TouchableOpacity
                      style={styles.checkRow}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: acknowledged }}
                      disabled={busyAction !== null}
                      onPress={() => setAcknowledged((prev) => !prev)}
                    >
                      <Ionicons
                        name={acknowledged ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={acknowledged ? COLORS.brand700 : COLORS.muted}
                      />
                      <Text style={styles.checkLabel}>
                        Xác nhận khách hàng đã kiểm tra hiện trạng & đồng ý bàn giao *
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                {isReceived && (
                  <View style={styles.panel}>
                    <Text style={styles.sectionTitle}>Đã chốt bàn giao xe</Text>
                    <Text style={styles.helper}>Người giao: {detail.handedOverBy || '—'}</Text>
                    <Text style={styles.helper}>
                      ODO: {detail.odometerAtReception?.toLocaleString('vi-VN') ?? '—'} km · Nhiên liệu: {fuelLabel(detail.fuelLevel ?? undefined)}
                    </Text>
                    {!!detail.exteriorChecklist?.length && (
                      <Text style={styles.helper}>Checklist: {detail.exteriorChecklist.join(', ')}</Text>
                    )}
                  </View>
                )}

                {isOpen && (
                  <View style={styles.panel}>
                    {!showCancelForm ? (
                      <TouchableOpacity
                        style={styles.dangerOutlineBtn}
                        disabled={busyAction !== null}
                        onPress={() => setShowCancelForm(true)}
                      >
                        <Text style={styles.dangerText}>Hủy phiếu tiếp nhận</Text>
                      </TouchableOpacity>
                    ) : (
                      <>
                        <Text style={styles.label}>Lý do hủy phiếu tiếp nhận *</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="VD: Khách đổi lịch / không đồng ý ký biên bản"
                          placeholderTextColor={COLORS.placeholder}
                          value={cancelReason}
                          onChangeText={setCancelReason}
                          editable={busyAction === null}
                        />
                        <View style={styles.btnRow}>
                          <TouchableOpacity
                            style={styles.secondaryBtn}
                            disabled={busyAction !== null}
                            onPress={() => setShowCancelForm(false)}
                          >
                            <Text style={styles.secondaryBtnText}>Quay lại</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.dangerOutlineBtn}
                            disabled={busyAction !== null}
                            onPress={() => void runAction('cancel', () => workshopIntakeService.cancelReception(detail.id, cancelReason))}
                          >
                            {busyAction === 'cancel' ? (
                              <ActivityIndicator size="small" color={COLORS.error} />
                            ) : (
                              <Text style={styles.dangerText}>Xác nhận hủy</Text>
                            )}
                          </TouchableOpacity>
                        </View>
                      </>
                    )}
                  </View>
                )}
              </>
            ) : (
              <View style={styles.panel}>
                <Text style={styles.errorText}>{error || 'Không tải được phiếu tiếp nhận.'}</Text>
                <TouchableOpacity style={styles.secondaryBtn} onPress={reloadDetail}>
                  <Text style={styles.secondaryBtnText}>Thử lại</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>

          {detail && (isWaiting || isChecking || isReceived) && (
            <View style={styles.stickyFooter}>
              <View style={styles.stickySummaryRow}>
                <Text style={styles.stickySummaryEyebrow} numberOfLines={1}>
                  {isWaiting
                    ? 'ĐANG CHỜ KHOANG'
                    : isChecking
                    ? acknowledged && activeItems.length > 0
                      ? 'SẴN SÀNG CHỐT BÀN GIAO'
                      : 'ĐANG KIỂM TRA TIẾP NHẬN'
                    : 'ĐÃ CHỐT BIÊN BẢN'}
                </Text>
                <Text style={styles.stickySummaryMeta} numberOfLines={1}>
                  {isReceived
                    ? `ODO ${detail.odometerAtReception?.toLocaleString('vi-VN') ?? '—'} km · ${activeItems.length} hạng mục`
                    : `${activeItems.length} hạng mục · ${photos.length} ảnh`}
                </Text>
              </View>

              {isWaiting && (
                <MotionPressable
                  haptic="medium"
                  contentStyle={styles.primaryBtn}
                  disabled={busyAction !== null}
                  accessibilityRole="button"
                  onPress={() => void runAction('checking', () => workshopIntakeService.startReceptionChecking(detail.id))}
                >
                  {busyAction === 'checking' ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <>
                      <Ionicons name="play-outline" size={16} color={COLORS.white} accessible={false} />
                      <Text style={styles.primaryBtnText}>Bắt đầu kiểm tra xe</Text>
                    </>
                  )}
                </MotionPressable>
              )}

              {isChecking && (
                <View style={styles.stickyBtnRow}>
                  <TouchableOpacity
                    style={styles.stickySecondaryBtn}
                    disabled={busyAction !== null}
                    accessibilityRole="button"
                    accessibilityLabel="Đưa phiếu về hàng chờ khoang"
                    onPress={() => void runAction('waiting', () => workshopIntakeService.returnReceptionToWaiting(detail.id))}
                  >
                    {busyAction === 'waiting' ? (
                      <ActivityIndicator size="small" color={COLORS.peacockDark} />
                    ) : (
                      <Text style={styles.secondaryBtnText} numberOfLines={1}>Hàng chờ</Text>
                    )}
                  </TouchableOpacity>
                  <MotionPressable
                    haptic="medium"
                    style={styles.stickyPrimaryWrap}
                    contentStyle={styles.primaryBtn}
                    disabled={busyAction !== null}
                    accessibilityRole="button"
                    onPress={() => void handleFinalize()}
                  >
                    {busyAction === 'receive' ? (
                      <ActivityIndicator color={COLORS.white} />
                    ) : (
                      <>
                        <Ionicons name="checkmark-done-outline" size={17} color={COLORS.white} accessible={false} />
                        <Text style={styles.primaryBtnText}>Chốt bàn giao xe</Text>
                      </>
                    )}
                  </MotionPressable>
                </View>
              )}

              {isReceived && (
                <MotionPressable
                  haptic="medium"
                  contentStyle={styles.primaryBtn}
                  disabled={busyAction !== null}
                  accessibilityRole="button"
                  onPress={() => void handleCreateJobCard()}
                >
                  {busyAction === 'jobcard' ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <>
                      <Ionicons name="document-text-outline" size={17} color={COLORS.white} accessible={false} />
                      <Text style={styles.primaryBtnText}>Lập Lệnh sửa chữa</Text>
                    </>
                  )}
                </MotionPressable>
              )}
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = (COLORS: ThemedColors, theme: RoleThemePalette) => StyleSheet.create({
  fill: { flex: 1 },
  screen: { flex: 1, backgroundColor: theme.canvas },
  header: {
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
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
  title: { ...TYPOGRAPHY.h2, color: theme.ink },
  secondary: { ...TYPOGRAPHY.caption, color: theme.muted },
  content: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 40 },
  panel: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: theme.border,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  sectionTitle: { ...TYPOGRAPHY.h3, color: theme.ink },
  label: { ...TYPOGRAPHY.bodyBold, color: COLORS.text, marginTop: SPACING.xs },
  helper: { ...TYPOGRAPHY.caption, color: COLORS.muted },
  itemTitle: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.text },
  listRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    paddingTop: SPACING.xs,
    gap: 2,
  },
  addRow: { flexDirection: 'row', gap: SPACING.xs, alignItems: 'center', marginTop: SPACING.xs },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSubtle,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: COLORS.text,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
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
  chipActive: { backgroundColor: COLORS.seaGlassSoft, borderColor: COLORS.seaGlass, borderWidth: 1.5 },
  chipText: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.text },
  chipTextActive: { color: COLORS.peacockDark, fontFamily: FONTS.bold },
  btnRow: { flexDirection: 'row', gap: SPACING.sm },
  primaryBtn: {
    minHeight: 48,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.brand700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  smallPrimaryBtn: {
    minHeight: 46,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.brand700,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.white },
  secondaryBtn: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1.25,
    borderColor: COLORS.seaGlass,
    backgroundColor: COLORS.seaGlassSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  secondaryBtnText: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.peacockDark },
  dangerOutlineBtn: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.error,
    backgroundColor: COLORS.errorSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.error },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 44,
  },
  checkLabel: { flex: 1, fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.text },
  photoRow: { flexDirection: 'row', gap: SPACING.sm },
  photoThumb: {
    width: 84,
    height: 84,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.errorSoft,
  },
  errorText: { flex: 1, fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.error },
  stickyFooter: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
    gap: SPACING.xs,
  },
  stickySummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  stickySummaryEyebrow: {
    fontFamily: FONTS.extraBold,
    fontSize: 11,
    letterSpacing: 0.45,
    color: theme.primaryDark,
    flexShrink: 1,
  },
  stickySummaryMeta: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: theme.muted,
    fontVariant: ['tabular-nums'],
  },
  stickyBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  stickySecondaryBtn: {
    flex: 0.72,
    minHeight: 48,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1.25,
    borderColor: COLORS.seaGlass,
    backgroundColor: COLORS.seaGlassSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickyPrimaryWrap: {
    flex: 1.45,
  },
});
