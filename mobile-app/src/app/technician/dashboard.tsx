// src/app/technician/dashboard.tsx
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Vibration,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Href, Redirect, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { JobTaskStatus } from '../../types/database';
import {
  workshopService,
  TechnicianJobTask,
} from '../../services/workshopService';
import {
  USE_WORKSHOP_TECH_API,
  workshopTechnicianService,
} from '../../services/workshopTechnicianService';
import {
  socketService,
  SocketConnectionState,
  ServiceProgressEvent,
  USE_MOCK_SOCKET,
} from '../../services/socketService';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING, STAFF_CONTENT } from '../../theme/tokens';
import { StaffHeader, StaffOverview } from '../../components/StaffShell';
import { useLuxuryModal } from '../../components/LuxuryModal';
import { ImageViewer } from '../../components/ImageViewer';
import { useRefresh } from '../../hooks/useRefresh';

type FilterType = 'ALL' | 'WAITING' | 'IN_PROGRESS' | 'FINISHED';
const useNativeWorkshopSocket = USE_WORKSHOP_TECH_API && !USE_MOCK_SOCKET && Platform.OS !== 'web';

const formatDurationClock = (totalSeconds: number): string => {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function TechnicianDashboardScreen() {
  if (USE_WORKSHOP_TECH_API && !workshopTechnicianService.hasSession()) {
    return <Redirect href={{ pathname: '/', params: { step: 'login' } }} />;
  }
  return <TechnicianWorkScreen />;
}

function bayLabel(task: TechnicianJobTask): string {
  return task.bay_number ?? (task.bay_id == null ? 'Chưa xếp khoang' : `BAY-${task.bay_id}`);
}

function TechnicianWorkScreen() {
  const router = useRouter();
  const { showModal } = useLuxuryModal();
  const [tasks, setTasks] = useState<TechnicianJobTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterType>('ALL');
  const latestTaskRequest = useRef(0);
  const statusUpdateLock = useRef(false);

  // Đồng hồ bấm giờ thực tế (Live Labor Clock) cho các khoang đang sửa chữa
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(845); // Mặc định 14 phút 05 giây

  // State mở trình xem ảnh toàn màn hình (ImageViewer) cho Kỹ thuật viên
  const [viewerImages, setViewerImages] = useState<string[]>([]);
  const [viewerIndex, setViewerIndex] = useState<number>(0);
  const [viewerVisible, setViewerVisible] = useState<boolean>(false);
  const [viewerTitle, setViewerTitle] = useState<string>('');

  // State kết nối WebSocket & hiệu ứng Realtime
  const [socketState, setSocketState] =
    useState<SocketConnectionState>('DISCONNECTED');
  const [realtimeToast, setRealtimeToast] = useState<string | null>(null);
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null);

  const [toastAnim] = useState(() => new Animated.Value(0));
  const [newCardAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (USE_WORKSHOP_TECH_API) return;
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const openIntakeImageViewer = (
    images: string[],
    index: number,
    task: TechnicianJobTask
  ) => {
    setViewerImages(images);
    setViewerIndex(index);
    setViewerTitle(
      `${task.license_plate ?? 'Xe xưởng'} • ${
        task.job_card_number ?? task.job_card_id
      }`
    );
    setViewerVisible(true);
  };

  const triggerRealtimeFeedback = useCallback(
    (event: ServiceProgressEvent) => {
      try {
        Vibration.vibrate(60);
      } catch {
        // Ignore on emulator without vibration
      }

      setHighlightedTaskId(event.task.task_id);
      setRealtimeToast(
        `${event.dispatchedBy} vừa giao việc tại ${
          event.task.bay_number ?? `BAY-${event.task.bay_id}`
        } (${event.task.license_plate})`
      );

      toastAnim.setValue(0);
      newCardAnim.setValue(0.92);

      Animated.parallel([
        Animated.spring(toastAnim, {
          toValue: 1,
          damping: 16,
          stiffness: 180,
          useNativeDriver: true,
        }),
        Animated.spring(newCardAnim, {
          toValue: 1,
          damping: 14,
          stiffness: 200,
          useNativeDriver: true,
        }),
      ]).start();

      setTimeout(() => {
        Animated.timing(toastAnim, {
          toValue: 0,
          duration: 250,
          useNativeDriver: true,
        }).start(() => setRealtimeToast(null));
      }, 4200);
    },
    [newCardAnim, toastAnim]
  );

  const fetchTasks = useCallback(
    async (initialLoad: boolean, notifyError = true) => {
      const requestNumber = ++latestTaskRequest.current;
      try {
        const data = await (USE_WORKSHOP_TECH_API ? workshopTechnicianService : workshopService)
          .getTechnicianTasks();
        if (requestNumber === latestTaskRequest.current) setTasks(data);
      } catch (error) {
        if (notifyError && requestNumber === latestTaskRequest.current) {
          showModal({
            type: 'error',
            title: 'Lỗi đồng bộ khoang xưởng',
            message: USE_WORKSHOP_TECH_API && error instanceof Error
              ? error.message
              : 'Không thể tải danh sách công việc kỹ thuật. Vui lòng thử lại.',
          });
        }
      } finally {
        if (initialLoad) setLoading(false);
      }
    },
    [showModal]
  );

  const invalidateTaskRequests = useCallback(() => { latestTaskRequest.current++; }, []);

  useEffect(() => {
    const initialLoad = setTimeout(() => void fetchTasks(true), 0);
    const cancelLoad = () => {
      clearTimeout(initialLoad);
      invalidateTaskRequests();
    };
    if (USE_WORKSHOP_TECH_API) {
      if (!useNativeWorkshopSocket) return cancelLoad;

      let refreshTimer: ReturnType<typeof setTimeout> | undefined;
      const unsubState = socketService.onConnectionStateChange(setSocketState);
      void socketService.connect({
        ...workshopTechnicianService.socketConnection(),
        onTaskChange: () => {
          if (refreshTimer !== undefined) return;
          refreshTimer = setTimeout(() => {
            refreshTimer = undefined;
            void fetchTasks(false, false);
          }, 200);
        },
      });
      return () => {
        cancelLoad();
        if (refreshTimer !== undefined) clearTimeout(refreshTimer);
        unsubState();
        socketService.disconnect();
      };
    }
    void socketService.connect();

    const unsubState = socketService.onConnectionStateChange((nextState) => {
      setSocketState(nextState);
    });

    const unsubProgress = socketService.subscribeProgress((event) => {
      const updatedList = workshopService.prependRealtimeTask(event.task);
      setTasks(updatedList);
      setFilter('ALL');
      triggerRealtimeFeedback(event);
    });

    return () => {
      cancelLoad();
      unsubState();
      unsubProgress();
      socketService.disconnect();
    };
  }, [fetchTasks, invalidateTaskRequests, triggerRealtimeFeedback]);

  const { refreshing, onRefresh } = useRefresh(async () => {
    await fetchTasks(false);
  });

  const handleSimulateRealtimeDispatch = () => {
    socketService.simulateForemanDispatch();
  };

  const executeStatusChange = async (
    task: TechnicianJobTask,
    nextStatus: JobTaskStatus
  ) => {
    if (statusUpdateLock.current) return;
    statusUpdateLock.current = true;
    setUpdatingId(task.task_id);
    try {
      const updated = USE_WORKSHOP_TECH_API
        ? await workshopTechnicianService.updateTaskStatus(task, nextStatus)
        : await workshopService.updateTaskStatus(task.task_id, task.job_card_id, nextStatus);
      if (USE_WORKSHOP_TECH_API) {
        latestTaskRequest.current++;
        setTasks((current) => current.map((row) => row.task_id === updated.task_id ? updated : row));
      }
      await fetchTasks(false);

      if (nextStatus === 'FINISHED') {
        const pendingQc = !USE_WORKSHOP_TECH_API || updated.job_card_status === 'QC_PENDING';
        showModal({
          type: 'success',
          title: 'Hoàn thành hạng mục',
          message: pendingQc
            ? 'Phiếu đã chuyển sang chờ Quản đốc nghiệm thu.'
            : 'Workshop đã lưu trạng thái hoàn thành cho hạng mục này.',
          receipt: {
            code: updated.job_card_number ?? updated.job_card_id,
            badgeText: pendingQc ? 'CHỜ NGHIỆM THU QC' : 'ĐÃ HOÀN THÀNH HẠNG MỤC',
            primaryLabel: 'Biển số & Khoang dịch vụ',
            primaryValue: `${updated.license_plate ?? 'Xe xưởng'} • ${bayLabel(updated)}`,
            rows: [
              { label: 'Số khung (VIN)', value: updated.vin ?? 'Đang cập nhật' },
              { label: 'Hạng mục thực hiện', value: updated.task_name },
              {
                label: 'Ảnh hiện trạng tiếp nhận',
                value: updated.intake_images?.length
                  ? `Đã đối chiếu ${updated.intake_images.length} ảnh`
                  : 'Không đính kèm ảnh',
              },
              {
                label: 'Giờ công định mức',
                value: `${updated.standard_labor_hours} giờ`,
              },
              {
                label: 'Bắt đầu / Kết thúc',
                value: `${updated.started_at || '--:--'} → ${
                  updated.finished_at || '--:--'
                }`,
                highlight: true,
              },
            ],
          },
        });
      }
    } catch (error) {
      showModal({
        type: 'error',
        title: 'Cập nhật thất bại',
        message: USE_WORKSHOP_TECH_API && error instanceof Error
          ? error.message
          : 'Không thể cập nhật trạng thái công việc lúc này.',
      });
    } finally {
      statusUpdateLock.current = false;
      setUpdatingId(null);
    }
  };

  const handleStatusChange = (
    task: TechnicianJobTask,
    nextStatus: JobTaskStatus
  ) => {
    if (nextStatus === 'FINISHED') {
      showModal({
        type: 'confirm',
        title: USE_WORKSHOP_TECH_API ? 'Xác nhận hoàn thành hạng mục?' : 'Xác nhận hoàn tất & chuyển QC?',
        message: `Bạn xác nhận đã hoàn thành hạng mục cho xe ${
          task.license_plate ?? task.vin ?? ''
        } tại ${bayLabel(task)}?`,
        actions: [
          { label: 'Kiểm tra lại', variant: 'secondary' },
          {
            label: 'Xác nhận hoàn thành',
            variant: 'primary',
            onPress: () => executeStatusChange(task, 'FINISHED'),
          },
        ],
      });
      return;
    }
    void executeStatusChange(task, nextStatus);
  };

  const handleConfirmLogout = () => {
    showModal({
      type: 'confirm',
      title: 'Đăng xuất ca Kỹ thuật viên?',
      message: 'Bạn có chắc chắn muốn rời khỏi màn hình điều phối khoang xưởng?',
      actions: [
        { label: 'Ở lại', variant: 'secondary' },
        {
          label: 'Đăng xuất',
          variant: 'danger',
          onPress: () => {
            workshopTechnicianService.signOut();
            router.replace('/?step=login' as Href);
          },
        },
      ],
    });
  };

  const isWaiting = (s: JobTaskStatus) => s === 'DISPATCHED' || s === 'PENDING';
  const isWorking = (s: JobTaskStatus) => s === 'IN_PROGRESS' || s === 'PAUSED';
  const isDone = (s: JobTaskStatus) => s === 'FINISHED';

  const countWaiting = tasks.filter((t) => isWaiting(t.status)).length;
  const countInProgress = tasks.filter((t) => isWorking(t.status)).length;
  const countFinished = tasks.filter((t) => isDone(t.status)).length;

  const filteredTasks = tasks.filter((t) => {
    if (filter === 'WAITING') return isWaiting(t.status);
    if (filter === 'IN_PROGRESS') return isWorking(t.status);
    if (filter === 'FINISHED') return isDone(t.status);
    return true;
  });

  const renderStatusBadge = (status: JobTaskStatus) => {
    switch (status) {
      case 'IN_PROGRESS':
        return (
          <View style={[styles.badge, { backgroundColor: COLORS.brandBlueSoft }]}>
            <Text style={[styles.badgeText, { color: COLORS.brand600 }]}>
              ● ĐANG SỬA CHỮA
            </Text>
          </View>
        );
      case 'PAUSED':
        return (
          <View style={[styles.badge, { backgroundColor: COLORS.warningSoft }]}>
            <Text style={[styles.badgeText, { color: COLORS.warning }]}>⏸ TẠM DỪNG</Text>
          </View>
        );
      case 'FINISHED':
        return (
          <View style={[styles.badge, { backgroundColor: COLORS.successSoft }]}>
            <Text style={[styles.badgeText, { color: COLORS.success }]}>
              {USE_WORKSHOP_TECH_API ? '✓ ĐÃ XONG' : '✓ ĐÃ XONG (CHỜ QC)'}
            </Text>
          </View>
        );
      default:
        return (
          <View style={[styles.badge, { backgroundColor: COLORS.mist }]}>
            <Text style={[styles.badgeText, { color: COLORS.muted }]}>
              ⏳ CHỜ NHẬN VIỆC
            </Text>
          </View>
        );
    }
  };

  const filterTabs: { key: FilterType; label: string }[] = [
    { key: 'ALL', label: `Tất cả (${tasks.length})` },
    { key: 'WAITING', label: `Chờ làm (${countWaiting})` },
    { key: 'IN_PROGRESS', label: `Đang sửa (${countInProgress})` },
    { key: 'FINISHED', label: `Đã xong (${countFinished})` },
  ];

  const demoSocketLabel =
    socketState === 'CONNECTED' ? 'WS LIVE' : socketState === 'MOCK_READY' ? 'WS REALTIME' : 'CONNECTING';
  const workshopSocketLabel = useNativeWorkshopSocket && socketState === 'CONNECTED'
    ? 'Workshop · Đã kết nối WebSocket'
    : 'Workshop · Kéo xuống để tải lại';
  const socketLabel = USE_WORKSHOP_TECH_API ? workshopSocketLabel : demoSocketLabel;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StaffHeader onLogout={handleConfirmLogout} disabled={updatingId !== null} />

      {/* TOAST THÔNG BÁO KHI CÓ LỆNH MỚI ĐẨY VỀ QUA WEBSOCKET */}
      {realtimeToast && (
        <Animated.View
          style={[
            styles.toastBanner,
            SHADOWS.floating,
            {
              opacity: toastAnim,
              transform: [
                {
                  translateY: toastAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-16, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={styles.toastIconWrap}>
            <Ionicons name="flash" size={14} color={COLORS.white} />
          </View>
          <Text style={styles.toastText}>{realtimeToast}</Text>
        </Animated.View>
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[COLORS.brand600, COLORS.ink]}
            tintColor={COLORS.brand600}
            title="Đang làm mới tiến độ 25 khoang xưởng..."
            titleColor={COLORS.muted}
          />
        }
      >
        <StaffOverview
          title="Công việc tại xưởng"
          context={USE_WORKSHOP_TECH_API ? 'Kỹ thuật viên · Việc được giao' : 'Kỹ thuật viên · 25 khoang'}
          status={socketLabel}
          icon="construct-outline"
        />
        {/* NÚT GIẢ LẬP QUẢN ĐỐC GIAO VIỆC MỚI (REALTIME WEBSOCKET) */}
        {!USE_WORKSHOP_TECH_API && <TouchableOpacity
          activeOpacity={0.85}
          style={[styles.realtimeSimBtn, SHADOWS.card]}
          onPress={handleSimulateRealtimeDispatch}
        >
          <View style={styles.realtimeSimIconWrap}>
            <Ionicons name="flash" size={18} color={COLORS.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.realtimeSimTitle}>
              ⚡ Giả lập Quản đốc giao việc (Realtime)
            </Text>
            <Text style={styles.realtimeSimSub}>
              Nhận lệnh điều phối tức thì qua WebSocket
            </Text>
          </View>
          <Ionicons name="add-circle" size={22} color={COLORS.brand600} />
        </TouchableOpacity>}

        {/* 3 Ô THỐNG KÊ BẤM ĐƯỢC TRỰC TIẾP ĐỂ LỌC */}
        <View style={styles.statsRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.statBox,
              SHADOWS.card,
              filter === 'WAITING' && styles.statBoxActiveDark,
            ]}
            onPress={() => setFilter(filter === 'WAITING' ? 'ALL' : 'WAITING')}
          >
            <Text
              style={[
                styles.statNumber,
                filter === 'WAITING' && styles.statNumberActiveDark,
              ]}
            >
              {countWaiting}
            </Text>
            <Text
              style={[
                styles.statLabel,
                filter === 'WAITING' && styles.statLabelActiveDark,
              ]}
            >
              Chờ làm
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.statBox,
              SHADOWS.card,
              filter === 'IN_PROGRESS' && styles.statBoxActiveBlue,
            ]}
            onPress={() =>
              setFilter(filter === 'IN_PROGRESS' ? 'ALL' : 'IN_PROGRESS')
            }
          >
            <Text style={[styles.statNumber, { color: COLORS.brand600 }]}>
              {countInProgress}
            </Text>
            <Text
              style={[
                styles.statLabel,
                { color: COLORS.brand600 },
                filter === 'IN_PROGRESS' && { fontFamily: FONTS.extraBold },
              ]}
            >
              Đang thực hiện
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.statBox,
              SHADOWS.card,
              filter === 'FINISHED' && styles.statBoxActiveGreen,
            ]}
            onPress={() => setFilter(filter === 'FINISHED' ? 'ALL' : 'FINISHED')}
          >
            <Text style={[styles.statNumber, { color: COLORS.success }]}>
              {countFinished}
            </Text>
            <Text
              style={[
                styles.statLabel,
                { color: COLORS.success },
                filter === 'FINISHED' && { fontFamily: FONTS.extraBold },
              ]}
            >
              Hoàn thành
            </Text>
          </TouchableOpacity>
        </View>

        {/* THANH TAB BỘ LỌC */}
        <View style={styles.filterRow}>
          {filterTabs.map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.filterTab, filter === tab.key && styles.filterTabActive]}
              onPress={() => setFilter(tab.key)}
            >
              <Text
                style={[
                  styles.filterTabText,
                  filter === tab.key && styles.filterTabTextActive,
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* DANH SÁCH LỆNH SỬA CHỮA TẠI KHOANG */}
        {loading ? (
          <ActivityIndicator
            size="large"
            color={COLORS.brand600}
            style={{ marginTop: 40 }}
          />
        ) : filteredTasks.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons
              name="checkmark-done-outline"
              size={34}
              color={COLORS.placeholder}
            />
            <Text style={styles.emptyText}>
              Không có hạng mục công việc nào trong trạng thái này.
            </Text>
          </View>
        ) : (
          filteredTasks.map((task) => {
            const isUpdating = updatingId === task.task_id;
            const isHighlighted = highlightedTaskId === task.task_id;
            const CardWrapper = isHighlighted ? Animated.View : View;
            const intakeImages = task.intake_images ?? [];
            const maxSeconds = Math.max(task.standard_labor_hours * 3600, 1);
            const progressRatio = Math.min((elapsedSeconds / maxSeconds) * 100, 95);

            return (
              <CardWrapper
                key={task.task_id}
                style={[
                  styles.taskCard,
                  SHADOWS.card,
                  isHighlighted && styles.taskCardHighlighted,
                  isHighlighted && { transform: [{ scale: newCardAnim }] },
                ]}
              >
                <View style={styles.cardTopRow}>
                  <View style={styles.bayTag}>
                    <Ionicons name="build-outline" size={12} color={COLORS.white} />
                    <Text style={styles.bayTagText}>
                      {bayLabel(task)}
                    </Text>
                  </View>
                  {renderStatusBadge(task.status)}
                </View>

                <View style={styles.vehicleRow}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={styles.plateText}>
                      {task.license_plate ?? 'Chưa cấp biển'}
                    </Text>
                    <Text style={styles.vinSubText} numberOfLines={1}>
                      VIN: {task.vin ?? 'Đang cập nhật'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.jcNumber}>
                      {task.job_card_number ?? task.job_card_id}
                    </Text>
                    <Text style={styles.laborHours}>
                      Định mức: {task.standard_labor_hours} giờ
                    </Text>
                  </View>
                </View>

                {/* ĐỒNG HỒ BẤM GIỜ SỬA CHỮA TRỰC TIẾP (LIVE LABOR CLOCK - SHOPMONKEY STYLE) */}
                {!USE_WORKSHOP_TECH_API && (task.status === 'IN_PROGRESS' || task.status === 'PAUSED') && (
                  <View style={styles.liveClockBox}>
                    <View style={styles.liveClockTop}>
                      <View style={styles.liveClockLeft}>
                        <Ionicons
                          name="stopwatch-outline"
                          size={15}
                          color={
                            task.status === 'PAUSED'
                              ? COLORS.warning
                              : COLORS.brand600
                          }
                        />
                        <Text style={styles.liveClockTitle}>
                          {task.status === 'PAUSED'
                            ? 'Đã tạm dừng bấm giờ'
                            : 'Thời gian thực hiện:'}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.liveClockValue,
                          task.status === 'PAUSED' && { color: COLORS.warning },
                        ]}
                      >
                        {formatDurationClock(elapsedSeconds)} / {task.standard_labor_hours}h
                      </Text>
                    </View>
                    <View style={styles.liveClockTrack}>
                      <View
                        style={[
                          styles.liveClockFill,
                          {
                            width: `${Math.max(progressRatio, 18)}%`,
                            backgroundColor:
                              task.status === 'PAUSED'
                                ? COLORS.warningBright
                                : COLORS.brand600,
                          },
                        ]}
                      />
                    </View>
                  </View>
                )}

                {/* THÔNG SỐ ODO & MỨC NHIÊN LIỆU LÚC TIẾP NHẬN */}
                {(task.mileage_at_intake !== undefined || task.fuel_level) && (
                  <View style={styles.intakeMetaRow}>
                    {task.mileage_at_intake !== undefined && (
                      <View style={styles.intakeMetaChip}>
                        <Ionicons
                          name="speedometer-outline"
                          size={13}
                          color={COLORS.brand600}
                        />
                        <Text style={styles.intakeMetaText}>
                          ODO: {task.mileage_at_intake.toLocaleString('vi-VN')} km
                        </Text>
                      </View>
                    )}
                    {task.fuel_level && (
                      <View style={styles.intakeMetaChip}>
                        <Ionicons
                          name="water-outline"
                          size={13}
                          color={COLORS.brand600}
                        />
                        <Text style={styles.intakeMetaText}>
                          Xăng: {task.fuel_level}
                        </Text>
                      </View>
                    )}
                  </View>
                )}

                <View style={styles.taskDescBox}>
                  <Text style={styles.taskDescLabel}>
                    Hạng mục công việc được giao:
                  </Text>
                  <Text style={styles.taskDescText}>{task.task_name}</Text>
                </View>

                {/* HÌNH ẢNH HIỆN TRẠNG XE TỪ CỐ VẤN DỊCH VỤ */}
                {intakeImages.length > 0 && (
                  <View style={styles.intakeGalleryBox}>
                    <View style={styles.intakeGalleryHeader}>
                      <View style={styles.intakeGalleryLeft}>
                        <Ionicons
                          name="images-outline"
                          size={14}
                          color={COLORS.brand600}
                        />
                        <Text style={styles.intakeGalleryTitle}>
                          Ảnh tiếp nhận ({intakeImages.length})
                        </Text>
                      </View>
                      <Text style={styles.intakeGalleryHint}>
                        Chạm để phóng to
                      </Text>
                    </View>

                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.intakeThumbRow}
                    >
                      {intakeImages.map((uri, idx) => (
                        <TouchableOpacity
                          key={`${task.task_id}-img-${idx}`}
                          activeOpacity={0.85}
                          style={styles.intakeThumbWrap}
                          onPress={() =>
                            openIntakeImageViewer(intakeImages, idx, task)
                          }
                        >
                          <Image source={{ uri }} style={styles.intakeThumb} />
                          <View style={styles.zoomBadge}>
                            <Text style={styles.zoomBadgeText}>🔍 Phóng to</Text>
                          </View>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}

                <View style={styles.timeRow}>
                  <Text style={styles.timeText}>
                    🕒 Bắt đầu:{' '}
                    <Text style={styles.timeBold}>{task.started_at || '--:--'}</Text>
                  </Text>
                  <Text style={styles.timeText}>
                    🏁 Kết thúc:{' '}
                    <Text style={styles.timeBold}>{task.finished_at || '--:--'}</Text>
                  </Text>
                </View>

                {isUpdating ? (
                  <ActivityIndicator
                    color={COLORS.brand600}
                    style={{ marginTop: 12 }}
                  />
                ) : (
                  <View style={styles.actionRow}>
                    {(task.status === 'DISPATCHED' ||
                      task.status === 'PENDING' ||
                      task.status === 'PAUSED') && (
                      <TouchableOpacity
                        style={styles.startBtn}
                        onPress={() => handleStatusChange(task, 'IN_PROGRESS')}
                      >
                        <Ionicons name="play" size={14} color={COLORS.white} />
                        <Text style={styles.startBtnText}>
                          {task.status === 'PAUSED'
                            ? 'Tiếp tục sửa chữa'
                            : 'Bắt đầu thực hiện'}
                        </Text>
                      </TouchableOpacity>
                    )}

                    {task.status === 'IN_PROGRESS' && (
                      <>
                        <TouchableOpacity
                          style={styles.pauseBtn}
                          onPress={() => handleStatusChange(task, 'PAUSED')}
                        >
                          <Text style={styles.pauseBtnText}>⏸ Tạm dừng</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.finishBtn}
                          onPress={() => handleStatusChange(task, 'FINISHED')}
                        >
                          <Ionicons name="checkmark" size={15} color={COLORS.white} />
                          <Text style={styles.finishBtnText}>
                            {USE_WORKSHOP_TECH_API ? 'Hoàn thành hạng mục' : 'Hoàn thành (Chuyển QC)'}
                          </Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                )}
              </CardWrapper>
            );
          })
        )}
      </ScrollView>

      <ImageViewer
        visible={viewerVisible}
        images={viewerImages}
        initialIndex={viewerIndex}
        title={viewerTitle}
        onClose={() => setViewerVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.ink,
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.sm,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: RADIUS.lg,
  },
  toastIconWrap: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.brand600,
    justifyContent: 'center',
    alignItems: 'center',
  },
  toastText: {
    flex: 1,
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 12,
  },

  scrollContent: { ...STAFF_CONTENT, padding: SPACING.lg, paddingBottom: 40 },
  realtimeSimBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.brand50,
    borderWidth: 1,
    borderColor: COLORS.brand200,
    borderRadius: RADIUS.card,
    padding: 13,
    marginBottom: 14,
  },
  realtimeSimIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: COLORS.brand600,
    justifyContent: 'center',
    alignItems: 'center',
  },
  realtimeSimTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 13,
    color: COLORS.text,
  },
  realtimeSimSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 2,
  },

  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  statBox: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.xl,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  statBoxActiveDark: { borderColor: COLORS.ink, backgroundColor: COLORS.ink },
  statBoxActiveBlue: {
    borderColor: COLORS.brand200,
    backgroundColor: COLORS.brand50,
  },
  statBoxActiveGreen: {
    borderColor: COLORS.successBg,
    backgroundColor: COLORS.successSoft,
  },
  statNumber: {
    fontFamily: FONTS.extraBold,
    fontSize: 22,
    color: COLORS.text,
  },
  statNumberActiveDark: { color: COLORS.white },
  statLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 3,
  },
  statLabelActiveDark: { color: 'rgba(255,255,255,0.75)' },

  filterRow: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: COLORS.mist,
    borderRadius: RADIUS.pill,
    padding: 4,
    marginBottom: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
  },
  filterTabActive: { backgroundColor: COLORS.ink },
  filterTabText: {
    fontFamily: FONTS.semibold,
    fontSize: 11,
    color: COLORS.muted,
  },
  filterTabTextActive: { color: COLORS.white, fontFamily: FONTS.bold },

  taskCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.card,
    padding: SPACING.lg,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  taskCardHighlighted: {
    borderColor: COLORS.brand600,
    borderWidth: 2,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  bayTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  bayTagText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 12,
  },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.pill },
  badgeText: {
    fontFamily: FONTS.extraBold,
    fontSize: 10,
    letterSpacing: 0.4,
  },

  vehicleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  plateText: {
    fontFamily: FONTS.extraBold,
    fontSize: 18,
    color: COLORS.brand600,
  },
  vinSubText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },
  jcNumber: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.text,
  },
  laborHours: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },

  liveClockBox: {
    marginTop: SPACING.md,
    padding: 12,
    backgroundColor: COLORS.brand50,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.brand200,
  },
  liveClockTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  liveClockLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveClockTitle: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.text,
  },
  liveClockValue: {
    fontFamily: FONTS.extraBold,
    fontSize: 13,
    color: COLORS.brand600,
  },
  liveClockTrack: {
    height: 6,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  liveClockFill: {
    height: '100%',
    borderRadius: RADIUS.pill,
  },

  intakeMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: SPACING.md,
  },
  intakeMetaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.mist,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  intakeMetaText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: COLORS.text,
  },

  taskDescBox: {
    backgroundColor: COLORS.mist,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    marginTop: SPACING.md,
  },
  taskDescLabel: {
    fontFamily: FONTS.extraBold,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: COLORS.muted,
    marginBottom: 5,
  },
  taskDescText: {
    fontFamily: FONTS.semibold,
    fontSize: 14,
    color: COLORS.text,
    lineHeight: 20,
  },

  intakeGalleryBox: {
    marginTop: SPACING.md,
    padding: SPACING.md,
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  intakeGalleryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  intakeGalleryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  intakeGalleryTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 12,
    color: COLORS.text,
  },
  intakeGalleryHint: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.muted,
  },
  intakeThumbRow: {
    flexDirection: 'row',
    gap: 10,
  },
  intakeThumbWrap: {
    width: 82,
    height: 82,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.mist,
  },
  intakeThumb: {
    width: '100%',
    height: '100%',
  },
  zoomBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    right: 4,
    backgroundColor: 'rgba(10, 12, 16, 0.72)',
    paddingVertical: 2,
    borderRadius: 6,
    alignItems: 'center',
  },
  zoomBadgeText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 9,
  },

  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    paddingHorizontal: 4,
  },
  timeText: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.muted },
  timeBold: { fontFamily: FONTS.bold, color: COLORS.text },

  actionRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  startBtn: {
    flex: 1,
    minHeight: 46,
    backgroundColor: COLORS.brand700,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  startBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 13,
  },
  pauseBtn: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1.5,
    borderColor: COLORS.warningBright,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.warningSoft,
  },
  pauseBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.warning,
    fontSize: 13,
  },
  finishBtn: {
    flex: 1.5,
    minHeight: 46,
    backgroundColor: COLORS.successStrong,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  finishBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 13,
  },

  emptyBox: { padding: 32, alignItems: 'center', gap: 10 },
  emptyText: {
    fontFamily: FONTS.regular,
    color: COLORS.muted,
    fontSize: 14,
    textAlign: 'center',
  },
});
