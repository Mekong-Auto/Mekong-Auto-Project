// src/app/technician/dashboard.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Vibration,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Reanimated, { useSharedValue } from 'react-native-reanimated';
import { Href, Redirect, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { JobTaskStatus } from '../../types/database';
import { identitySession, USE_IDENTITY_WORKSHOP } from '../../services/axiosClient';
import { biometricAuth } from '../../services/biometricAuth';
import { staffInitials } from '../../utils/staffQuickActions';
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
import { AUTOMOTIVE, FONTS, MOTION, RADIUS, SHADOWS, SPACING, STAFF_CONTENT, type RoleThemePalette } from '../../theme/tokens';
import { RoleThemeProvider, useRoleTheme, useThemedColors, useThemedStyles, type ThemedColors } from '../../theme/RoleThemeContext';
import { useAppForeground } from '../../hooks/useAppForeground';
import { StaffHeader, StaffOverview, useCanopyScrollSlack } from '../../components/StaffShell';
import { StaffSecuritySettingsModal } from '../../components/StaffSecuritySettingsModal';
import {
  AutomotiveBackdrop,
  AnimatedDockTabs,
  FloatingDock,
  LicensePlateBadge,
  SlidingSegmentControl,
  useCollapsibleDockScroll,
  useDockBottomInset,
} from '../../components/AutomotiveSurface';
import { useLuxuryModal } from '../../components/LuxuryModal';
import { useToast } from '../../components/LiquidToast';
import { ImageViewer } from '../../components/ImageViewer';
import { SlideToComplete } from '../../components/SlideToComplete';
import { WorkshopTaskPager } from '../../components/WorkshopTaskPager';
import { TodaySummaryBar } from '../../components/TodaySummaryBar';
import { DashboardSkeletonList, DirectionalTabStage, MotionPressable } from '../../components/MotionPrimitives';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { hapticMedium, hapticSelection, hapticSuccess } from '../../utils/haptics';
import { useRefresh } from '../../hooks/useRefresh';

import {
  canTechnicianEditTaskNotes,
  fuelLabel,
  getTechnicianTaskBlockReason,
  taskApprovalLabel,
} from '../../utils/workshopDisplay';

type FilterType = 'ALL' | 'WAITING' | 'IN_PROGRESS' | 'FINISHED';
const useNativeWorkshopSocket = USE_WORKSHOP_TECH_API && !USE_MOCK_SOCKET && Platform.OS !== 'web';
const WORKSHOP_TASKS_PER_PAGE = 12;
const isWaiting = (status: JobTaskStatus) => status === 'DISPATCHED' || status === 'PENDING';
const isWorking = (status: JobTaskStatus) => status === 'IN_PROGRESS' || status === 'PAUSED';
const isDone = (status: JobTaskStatus) => status === 'FINISHED';
const isClosedOrCancelled = (status: JobTaskStatus) => status === 'FINISHED' || status === 'CANCELLED';
const canEditTaskNotes = (task: TechnicianJobTask) => canTechnicianEditTaskNotes(task);

const formatDurationClock = (totalSeconds: number): string => {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function TechnicianDashboardScreen() {
  if (USE_WORKSHOP_TECH_API && !workshopTechnicianService.hasSession()) {
    return <Redirect href={{ pathname: '/', params: { step: 'login' } }} />;
  }
  return (
    <RoleThemeProvider role="TECHNICIAN">
      <TechnicianWorkScreen />
    </RoleThemeProvider>
  );
}

function bayLabel(task: TechnicianJobTask): string {
  return task.bay_number ?? (task.bay_id == null ? 'Chưa xếp khoang' : `BAY-${task.bay_id}`);
}

function normalizeTechSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function TechnicianWorkScreen() {
  const theme = useRoleTheme();
  const COLORS = useThemedColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showModal } = useLuxuryModal();
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<TechnicianJobTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [taskPage, setTaskPage] = useState(0);
  const [pageDetails, setPageDetails] = useState<{
    summaries: TechnicianJobTask[];
    details: TechnicianJobTask[];
  }>();
  const [techTab, setTechTab] = useState<'ACTIVE' | 'HISTORY'>('ACTIVE');
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [biometricActive, setBiometricActive] = useState(false);

  useEffect(() => {
    if (!USE_IDENTITY_WORKSHOP) return;
    let active = true;
    void biometricAuth.isEnrolledForRole('TECHNICIAN').then((enrolled) => {
      if (active) setBiometricActive(enrolled);
    });
    return () => {
      active = false;
    };
  }, []);
  const dockBottomInset = useDockBottomInset();
  const scrollView = useRef<FlatList<TechnicianJobTask>>(null);
  const scrollY = useSharedValue(0);
  const canopyHeight = useSharedValue(216);
  const { dockHidden, dockSlackBridge, onScroll, resetDock } = useCollapsibleDockScroll(scrollY);
  const {
    spacerHeight,
    onScrollViewLayout,
    onContentSizeChange,
    onCanopyHeightMeasured,
  } = useCanopyScrollSlack(canopyHeight, dockSlackBridge);
  const latestTaskRequest = useRef(0);
  const statusUpdateLock = useRef(false);

  // Đồng hồ bấm giờ thực tế (Live Labor Clock) cho các khoang đang sửa chữa
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(845); // Mặc định 14 phút 05 giây

  // State mở trình xem ảnh toàn màn hình (ImageViewer) cho Kỹ thuật viên
  const [viewerImages, setViewerImages] = useState<string[]>([]);
  const [viewerIndex, setViewerIndex] = useState<number>(0);
  const [viewerVisible, setViewerVisible] = useState<boolean>(false);
  const [viewerTitle, setViewerTitle] = useState<string>('');
  const [notesTask, setNotesTask] = useState<TechnicianJobTask | null>(null);
  const [notesDraft, setNotesDraft] = useState<string>('');
  const [notesGrade, setNotesGrade] = useState<'GOOD' | 'WATCH' | 'REPLACE' | null>(null);
  const [notesError, setNotesError] = useState<string>('');
  const [savingNotes, setSavingNotes] = useState<boolean>(false);
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>({});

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

  const openNotesModal = (task: TechnicianJobTask) => {
    hapticSelection();
    setNotesError('');
    setNotesTask(task);
    setNotesDraft(task.notes ?? '');
  };

  const closeNotesModal = () => {
    if (savingNotes) return;
    setNotesError('');
    setNotesTask(null);
    setNotesDraft('');
    setNotesGrade(null);
  };

  const applyTechGradePrefix = (grade: 'GOOD' | 'WATCH' | 'REPLACE') => {
    hapticSelection();
    const labels: Record<'GOOD' | 'WATCH' | 'REPLACE', string> = {
      GOOD: '[Đạt chuẩn]',
      WATCH: '[Cần theo dõi]',
      REPLACE: '[Khuyến nghị thay]',
    };
    const next = notesGrade === grade ? null : grade;
    setNotesGrade(next);
    setNotesDraft((prev) => {
      const stripped = prev.replace(/^\[(Đạt chuẩn|Cần theo dõi|Khuyến nghị thay)\]\s*/i, '').trimStart();
      if (!next) return stripped;
      return stripped ? `${labels[next]} ${stripped}` : `${labels[next]} `;
    });
  };

  const toggleTechTemplate = (tpl: string) => {
    hapticSelection();
    setNotesDraft((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return tpl;
      if (trimmed.toLowerCase().includes(tpl.toLowerCase())) {
        return trimmed
          .split(/\s*;\s*/)
          .filter((part) => part.toLowerCase() !== tpl.toLowerCase())
          .join('; ');
      }
      if (/^\[(Đạt chuẩn|Cần theo dõi|Khuyến nghị thay)\]$/.test(trimmed)) {
        return `${trimmed} ${tpl}`;
      }
      return `${trimmed.replace(/[;\s]+$/, '')}; ${tpl}`;
    });
  };

  const handleSaveTaskNotes = async () => {
    if (!notesTask || savingNotes) return;
    const cleanNotes = notesDraft.trim();
    if (cleanNotes.length > 4000) {
      setNotesError('Ghi chú kỹ thuật tối đa 4.000 ký tự.');
      return;
    }
    setNotesError('');
    setSavingNotes(true);
    try {
      const updated = USE_WORKSHOP_TECH_API
        ? await workshopTechnicianService.updateTaskNotes(notesTask, cleanNotes)
        : { ...notesTask, notes: cleanNotes || null };
      setTasks((prev) =>
        prev.map((item) => (item.task_id === updated.task_id ? { ...item, ...updated } : item)),
      );
      setPageDetails((prev) =>
        prev
          ? {
              ...prev,
              details: prev.details.map((item) =>
                item.task_id === updated.task_id ? { ...item, ...updated } : item,
              ),
            }
          : prev,
      );
      hapticSuccess();
      setNotesTask(null);
      setNotesDraft('');
      setNotesGrade(null);
      showToast('Đã lưu ghi chú kỹ thuật vào phiếu công việc', 'success');
    } catch (error) {
      setNotesError(error instanceof Error ? error.message : 'Không lưu được ghi chú kỹ thuật. Vui lòng thử lại.');
    } finally {
      setSavingNotes(false);
    }
  };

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
        const data = await (USE_WORKSHOP_TECH_API
          ? workshopTechnicianService.getTechnicianTasks() : workshopService.getTechnicianTasks(true));
        if (requestNumber === latestTaskRequest.current) {
          setTasks(data);
          setLoadError(null);
        }
      } catch (error) {
        if (requestNumber !== latestTaskRequest.current) return;
        const message = USE_WORKSHOP_TECH_API && error instanceof Error
          ? error.message
          : 'Không thể tải danh sách công việc kỹ thuật. Vui lòng thử lại.';
        setLoadError(message);
        if (notifyError) {
          showModal({
            type: 'error',
            title: 'Lỗi đồng bộ khoang xưởng',
            message,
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
    socketService.connectDemo();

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

  useAppForeground(() => {
    if (USE_WORKSHOP_TECH_API) {
      socketService.reconnectNow();
    }
    void fetchTasks(false, false);
  }, 10_000);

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
        : await workshopService.updateTaskStatus(task.task_id, task.job_card_id, nextStatus, true);
      if (USE_WORKSHOP_TECH_API) {
        latestTaskRequest.current++;
        setTasks((current) => current.map((row) => row.task_id === updated.task_id ? updated : row));
      }
      await fetchTasks(false);

      if (nextStatus === 'IN_PROGRESS') {
        showToast(`Đang thực hiện: ${task.task_name}`, 'info');
      } else if (nextStatus === 'PAUSED') {
        showToast(`Đã tạm dừng: ${task.task_name}`, 'warning');
      }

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

  const countWaiting = tasks.filter((t) => isWaiting(t.status)).length;
  const countInProgress = tasks.filter((t) => isWorking(t.status)).length;
  const countFinished = tasks.filter((t) => isDone(t.status)).length;
  const countActive = tasks.filter((t) => !isClosedOrCancelled(t.status)).length;
  const normalizedSearch = normalizeTechSearch(searchQuery);

  const filteredTasks = useMemo(() => {
    let base: TechnicianJobTask[];
    if (techTab === 'HISTORY' || filter === 'FINISHED') {
      base = tasks.filter((task) => isDone(task.status));
    } else if (filter === 'WAITING') {
      base = tasks.filter((task) => isWaiting(task.status));
    } else if (filter === 'IN_PROGRESS') {
      base = tasks.filter((task) => isWorking(task.status));
    } else {
      base = tasks.filter((task) => !isClosedOrCancelled(task.status));
    }
    if (!normalizedSearch) {
      // #5 Pin IN_PROGRESS tasks to the top of active list for instant lift-side focus
      if (techTab === 'ACTIVE' && filter === 'ALL') {
        return [...base].sort((a, b) => {
          const rank = (s: JobTaskStatus) => (s === 'IN_PROGRESS' ? 0 : s === 'PAUSED' ? 1 : 2);
          return rank(a.status) - rank(b.status);
        });
      }
      return base;
    }
    return base.filter((task) => {
      const haystack = normalizeTechSearch(
        [
          task.task_name,
          bayLabel(task),
          task.license_plate ?? '',
          task.vehicle_model ?? '',
          task.customer_name ?? '',
          task.vin ?? '',
          task.job_card_number ?? '',
          task.operation_code ?? '',
        ].join(' '),
      );
      return haystack.includes(normalizedSearch);
    });
  }, [filter, normalizedSearch, tasks, techTab]);

  const pageCount = Math.max(1, Math.ceil(filteredTasks.length / WORKSHOP_TASKS_PER_PAGE));
  const currentPage = Math.min(taskPage, pageCount - 1);
  const pageTasks = useMemo(() => {
    if (!USE_WORKSHOP_TECH_API) return filteredTasks;
    const start = currentPage * WORKSHOP_TASKS_PER_PAGE;
    return filteredTasks.slice(start, start + WORKSHOP_TASKS_PER_PAGE);
  }, [currentPage, filteredTasks]);

  useEffect(() => {
    if (!USE_WORKSHOP_TECH_API || pageTasks.length === 0) return;
    let active = true;
    void workshopTechnicianService.getTaskDetails(pageTasks)
      .then((details) => { if (active) setPageDetails({ summaries: pageTasks, details }); })
      .catch(() => {
        if (active) setPageDetails({ summaries: pageTasks, details: pageTasks });
      });
    return () => { active = false; };
  }, [pageTasks]);

  const visibleTasks = pageDetails?.summaries === pageTasks ? pageDetails.details : pageTasks;
  const changeFilter = (value: FilterType) => {
    setFilter(value);
    setTaskPage(0);
  };
  const changePage = (value: number) => {
    setTaskPage(value);
    scrollView.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const renderStatusBadge = (status: JobTaskStatus) => {
    switch (status) {
      case 'IN_PROGRESS':
        return (
          <View
            style={[
              styles.badge,
              styles.badgeInProgress,
              { backgroundColor: theme.soft, borderColor: theme.accent },
            ]}
          >
            <View style={[styles.badgeDot, { backgroundColor: theme.interactiveAccent }]} />
            <Text style={[styles.badgeText, { color: theme.primaryDark }]}>
              Đang sửa chữa
            </Text>
          </View>
        );
      case 'PAUSED':
        return (
          <View style={[styles.badge, { backgroundColor: COLORS.warningSoft, borderColor: COLORS.warningBg }]}>
            <View style={[styles.badgeDot, { backgroundColor: COLORS.warningBright }]} />
            <Text style={[styles.badgeText, { color: COLORS.warning }]}>Tạm dừng</Text>
          </View>
        );
      case 'FINISHED':
        return (
          <View style={[styles.badge, { backgroundColor: COLORS.successSoft, borderColor: COLORS.successBg }]}>
            <View style={[styles.badgeDot, { backgroundColor: COLORS.success }]} />
            <Text style={[styles.badgeText, { color: COLORS.success }]}>
              {USE_WORKSHOP_TECH_API ? 'Đã xong' : 'Đã xong · Chờ QC'}
            </Text>
          </View>
        );
      case 'CANCELLED':
        return (
          <View style={[styles.badge, { backgroundColor: COLORS.errorSoft, borderColor: COLORS.errorBg }]}>
            <View style={[styles.badgeDot, { backgroundColor: COLORS.error }]} />
            <Text style={[styles.badgeText, { color: COLORS.error }]}>Đã hủy</Text>
          </View>
        );
      default:
        return (
          <View style={[styles.badge, { backgroundColor: theme.mist2, borderColor: theme.line }]}>
            <View style={[styles.badgeDot, { backgroundColor: theme.muted }]} />
            <Text style={[styles.badgeText, { color: theme.ink }]}>
              Chờ nhận việc
            </Text>
          </View>
        );
    }
  };

  const filterTabs: { key: FilterType; label: string; count: number }[] = [
    { key: 'ALL', label: 'Đang mở', count: countActive },
    { key: 'WAITING', label: 'Chờ làm', count: countWaiting },
    { key: 'IN_PROGRESS', label: 'Đang sửa', count: countInProgress },
  ];

  const demoSocketLabel = socketState === 'CONNECTED' ? 'Trực tuyến'
    : socketState === 'MOCK_READY' ? 'Sẵn sàng' : 'Đang kết nối';
  const workshopSocketLabel = useNativeWorkshopSocket
    ? socketState === 'CONNECTED'
      ? 'Trực tiếp'
      : 'Đang đồng bộ'
    : undefined;
  const socketLabel = USE_WORKSHOP_TECH_API ? workshopSocketLabel : demoSocketLabel;

  const totalLaborHours = useMemo(
    () =>
      tasks
        .filter((t) => !isClosedOrCancelled(t.status))
        .reduce((acc, t) => acc + (t.standard_labor_hours ?? 0), 0),
    [tasks],
  );

  const displayedTasks = visibleTasks;
  const remainingQueueCount = useMemo(
    () => filteredTasks.filter((t) => t.status !== 'IN_PROGRESS').length,
    [filteredTasks],
  );

  useEffect(() => {
    resetDock();
  }, [techTab, taskPage, resetDock]);

  const switchTechTab = (next: 'ACTIVE' | 'HISTORY') => {
    hapticSelection();
    scrollY.set(0);
    resetDock();
    setTechTab(next);
    setTaskPage(0);
    if (next === 'HISTORY') changeFilter('FINISHED');
    else changeFilter('ALL');
    scrollView.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const handleKpiFilterPress = (target: FilterType) => {
    hapticSelection();
    if (techTab !== 'ACTIVE') {
      scrollY.set(0);
      resetDock();
      setTechTab('ACTIVE');
      changeFilter(target);
    } else if (target === 'ALL') {
      changeFilter('ALL');
    } else {
      changeFilter(filter === target ? 'ALL' : target);
    }
    scrollView.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const toggleTaskDetails = (taskId: string) => {
    hapticSelection();
    setExpandedTaskIds((prev) => ({
      ...prev,
      [taskId]: !prev[taskId],
    }));
  };

  const showDevDispatchDemo = Boolean(typeof __DEV__ !== 'undefined' && __DEV__ && !USE_WORKSHOP_TECH_API);

  const renderTaskCard = ({ item: task, index }: { item: TechnicianJobTask; index: number }) => {
    const isUpdating = updatingId === task.task_id;
    const isHighlighted = highlightedTaskId === task.task_id;
    const CardWrapper = isHighlighted ? Animated.View : View;
    const intakeImages = task.intake_images ?? [];
    const maxSeconds = Math.max(task.standard_labor_hours * 3600, 1);
    const progressRatio = Math.min((elapsedSeconds / maxSeconds) * 100, 95);
    const blockReason = USE_WORKSHOP_TECH_API ? getTechnicianTaskBlockReason(task) : null;
    const showApprovalTag =
      task.approval_status && task.approval_status !== 'NOT_REQUIRED';
    const isDetailsExpanded = Boolean(expandedTaskIds[task.task_id]);
    const showQueueDivider =
      techTab === 'ACTIVE' &&
      filter === 'ALL' &&
      task.status !== 'IN_PROGRESS' &&
      index > 0 &&
      displayedTasks[index - 1]?.status === 'IN_PROGRESS';

    // TIER 1 (FIELDDAY HERO CARD): High-contrast active lift-side card for IN_PROGRESS task
    if (task.status === 'IN_PROGRESS') {
      const heroClockLabel = !USE_WORKSHOP_TECH_API
        ? `${formatDurationClock(elapsedSeconds)} / ${task.standard_labor_hours}h`
        : task.started_at
        ? `Từ ${task.started_at} · ${task.standard_labor_hours}h`
        : `${task.standard_labor_hours?.toLocaleString('vi-VN') ?? '—'} giờ`;

      return (
        <CardWrapper
          style={[
            styles.heroTaskCard,
            SHADOWS.floating,
            { backgroundColor: theme.badgeBg },
            isHighlighted && { borderColor: '#6EE7B7', borderWidth: 2 },
            isHighlighted && { transform: [{ scale: newCardAnim }] },
          ]}
        >
          <View style={styles.heroBgLayer} pointerEvents="none">
            <Svg width="100%" height="100%" viewBox="0 0 320 260" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id={`techHero-${task.task_id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <Stop offset="0%" stopColor={theme.badgeBg} />
                  <Stop offset="100%" stopColor={theme.badgeBgEnd} />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="320" height="260" fill={`url(#techHero-${task.task_id})`} />
            </Svg>
          </View>

          <View style={styles.heroTopStrip}>
            <View style={styles.heroLiveBadge}>
              <View style={styles.heroLiveDot} />
              <Text
                style={styles.heroLiveLabel}
                numberOfLines={1}
                maxFontSizeMultiplier={MOTION.maxFontScale}
              >
                ĐANG THỰC HIỆN · {bayLabel(task).toUpperCase()}
              </Text>
            </View>
            <Text style={styles.heroClockText} numberOfLines={1}>
              {heroClockLabel}
            </Text>
          </View>

          <View style={styles.heroIdentityRow}>
            <View style={styles.heroIdentityCopy}>
              <Text accessibilityRole="header" style={[styles.heroTaskTitle, { color: theme.badgeInk }]}>
                {task.task_name}
              </Text>
              <Text style={styles.heroSubtitle} numberOfLines={1}>
                {[
                  task.vehicle_model,
                  task.job_card_number ?? task.job_card_id,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              {!!task.customer_name && (
                <Text style={styles.heroCustomerLine} numberOfLines={1}>
                  Khách: {task.customer_name}
                </Text>
              )}
            </View>
            {!!task.license_plate && <LicensePlateBadge plate={task.license_plate} compact />}
          </View>

          {(task.task_type === 'RECALL' || task.job_card_status === 'WAITING_PARTS' || showApprovalTag) && (
            <View style={styles.heroMetaTagRow}>
              {task.task_type === 'RECALL' && (
                <View style={styles.heroWarnPill}>
                  <Ionicons name="warning-outline" size={13} color="#FDE68A" accessible={false} />
                  <Text style={styles.heroWarnPillText}>Triệu hồi hãng</Text>
                </View>
              )}
              {task.job_card_status === 'WAITING_PARTS' && (
                <View style={styles.heroWarnPill}>
                  <Ionicons name="cube-outline" size={13} color="#FDE68A" accessible={false} />
                  <Text style={styles.heroWarnPillText}>Chờ phụ tùng</Text>
                </View>
              )}
              {showApprovalTag && (
                <View style={styles.heroInfoPill}>
                  <Text style={styles.heroInfoPillText}>
                    {taskApprovalLabel(task.approval_status)}
                  </Text>
                </View>
              )}
            </View>
          )}

          {!USE_WORKSHOP_TECH_API && (
            <View style={styles.heroProgressTrack} accessible={false}>
              <View
                style={[
                  styles.heroProgressFill,
                  { width: `${Math.max(progressRatio, 18)}%` },
                ]}
              />
            </View>
          )}

          {!!task.notes && (
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={!canEditTaskNotes(task)}
              onPress={canEditTaskNotes(task) ? () => openNotesModal(task) : undefined}
              style={styles.heroNotePreview}
            >
              <Ionicons name="document-text-outline" size={14} color="#FDE68A" accessible={false} />
              <Text style={styles.heroNotePreviewText} numberOfLines={2}>
                {task.notes}
              </Text>
            </TouchableOpacity>
          )}

          {/* 1-Tap Lift-Side Utility Row: Notes + Intake Photos + Vehicle Details */}
          <View style={styles.heroUtilityRow}>
            {canEditTaskNotes(task) && (
              <TouchableOpacity
                style={styles.heroUtilityBtn}
                accessibilityRole="button"
                accessibilityLabel={task.notes ? 'Chỉnh sửa ghi chú kỹ thuật' : 'Thêm ghi chú kỹ thuật'}
                onPress={() => openNotesModal(task)}
              >
                <Ionicons name="create-outline" size={15} color="#FFFFFF" accessible={false} />
                <Text style={styles.heroUtilityText} numberOfLines={1}>
                  {task.notes ? 'Sửa ghi chú' : 'Ghi chú'}
                </Text>
              </TouchableOpacity>
            )}
            {intakeImages.length > 0 && (
              <TouchableOpacity
                style={styles.heroUtilityBtn}
                accessibilityRole="button"
                accessibilityLabel={`Xem ngay ${intakeImages.length} ảnh tiếp nhận`}
                onPress={() => openIntakeImageViewer(intakeImages, 0, task)}
              >
                <Ionicons name="camera-outline" size={15} color="#FFFFFF" accessible={false} />
                <Text style={styles.heroUtilityText} numberOfLines={1}>
                  Xem ảnh ({intakeImages.length})
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[
                styles.heroUtilityBtn,
                !canEditTaskNotes(task) && intakeImages.length === 0 ? { flex: 1 } : styles.heroUtilityCompactBtn,
              ]}
              accessibilityRole="button"
              accessibilityState={{ expanded: isDetailsExpanded }}
              accessibilityLabel={isDetailsExpanded ? 'Thu gọn chi tiết xe' : 'Xem chi tiết xe'}
              onPress={() => toggleTaskDetails(task.task_id)}
            >
              <Ionicons
                name={isDetailsExpanded ? 'chevron-up' : 'information-circle-outline'}
                size={15}
                color="#FFFFFF"
                accessible={false}
              />
              <Text style={styles.heroUtilityText} numberOfLines={1}>
                {isDetailsExpanded ? 'Thu gọn' : 'Chi tiết'}
              </Text>
            </TouchableOpacity>
          </View>

          {isDetailsExpanded && (
            <View style={styles.heroDetailsDrawer}>
              <View style={styles.heroDetailsRow}>
                <Text selectable style={styles.heroDetailText} numberOfLines={1}>
                  VIN · {task.vin ?? 'Đang cập nhật'}
                </Text>
                {!!task.operation_code && (
                  <Text selectable style={styles.heroOpCodePill} numberOfLines={1}>
                    {task.operation_code}
                  </Text>
                )}
              </View>
              <View style={styles.heroDetailsChipRow}>
                {task.mileage_at_intake !== undefined && (
                  <Text style={styles.heroDetailMeta}>
                    ODO: {task.mileage_at_intake.toLocaleString('vi-VN')} km
                  </Text>
                )}
                {!!task.fuel_level && (
                  <Text style={styles.heroDetailMeta}>
                    Nhiên liệu: {fuelLabel(task.fuel_level)}
                  </Text>
                )}
                <Text style={styles.heroDetailMeta}>
                  Bắt đầu: {task.started_at || '--:--'}
                </Text>
              </View>
              {intakeImages.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.intakeThumbRow}
                >
                  {intakeImages.map((uri, idx) => (
                    <TouchableOpacity
                      key={`${task.task_id}-hero-img-${idx}`}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                      accessibilityLabel={`Xem ảnh tiếp nhận ${idx + 1} của ${intakeImages.length}`}
                      style={styles.heroThumbWrap}
                      onPress={() => openIntakeImageViewer(intakeImages, idx, task)}
                    >
                      <Image source={{ uri }} style={styles.intakeThumb} />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </View>
          )}

          {isUpdating ? (
            <ActivityIndicator color="#FFFFFF" style={{ marginTop: 12 }} />
          ) : blockReason ? (
            <View style={styles.heroBlockedNotice} accessibilityLiveRegion="polite">
              <Ionicons name="lock-closed-outline" size={15} color="#FDE68A" accessible={false} />
              <Text style={styles.heroBlockedText}>{blockReason}</Text>
            </View>
          ) : (
            <View style={styles.heroActionRow}>
              <MotionPressable
                haptic="light"
                style={{ flex: 0.78 }}
                contentStyle={styles.heroPauseBtn}
                accessibilityRole="button"
                onPress={() => void handleStatusChange(task, 'PAUSED')}
              >
                <Ionicons name="pause" size={14} color="#FDE68A" accessible={false} />
                <Text style={styles.heroPauseBtnText}>Tạm dừng</Text>
              </MotionPressable>
              <SlideToComplete
                variant="hero"
                label={USE_WORKSHOP_TECH_API ? 'Trượt hoàn thành' : 'Trượt · Chuyển QC'}
                loading={isUpdating}
                disabled={updatingId !== null}
                onComplete={() => void handleStatusChange(task, 'FINISHED')}
              />
            </View>
          )}
        </CardWrapper>
      );
    }

    // TIER 2 (COMPACT QUEUE / HISTORY CARD): Scannable 2-3 lines + 1-tap Start & Photo + Tap to expand
    const isStartable =
      !blockReason &&
      (task.status === 'DISPATCHED' ||
        task.status === 'PENDING' ||
        task.status === 'PAUSED');
    const queueMetaLine = [
      task.vehicle_model,
      `${task.standard_labor_hours?.toLocaleString('vi-VN') ?? '—'}h`,
      task.status === 'FINISHED' && task.finished_at
        ? `Xong ${task.finished_at}`
        : task.job_card_number ?? null,
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <View>
        {showQueueDivider && (
          <View style={styles.queueSectionHeader}>
            <Text style={[styles.queueSectionTitle, { color: theme.muted }]}>
              TIẾP THEO · {remainingQueueCount} VIỆC CHỜ
            </Text>
          </View>
        )}
        <CardWrapper
          style={[
            styles.queueCard,
            SHADOWS.card,
            { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder },
            task.status === 'PAUSED' && { borderColor: COLORS.warningBright },
            isHighlighted && [styles.taskCardHighlighted, { borderColor: theme.interactiveAccent }],
            isHighlighted && { transform: [{ scale: newCardAnim }] },
          ]}
        >
          <View style={styles.queueTopFlex}>
            <TouchableOpacity
              style={styles.queueMainTap}
              activeOpacity={0.78}
              accessibilityRole="button"
              accessibilityState={{ expanded: isDetailsExpanded }}
              accessibilityLabel={`${bayLabel(task)}, ${task.task_name}. Chạm để ${isDetailsExpanded ? 'thu gọn' : 'xem chi tiết'}`}
              onPress={() => toggleTaskDetails(task.task_id)}
            >
              <View style={styles.queueBadgeRow}>
                <View style={[styles.queueBayPill, { backgroundColor: theme.soft, borderColor: theme.accent }]}>
                  <Text
                    style={[styles.queueBayText, { color: theme.primaryDark }]}
                    maxFontSizeMultiplier={MOTION.maxFontScale}
                  >
                    {bayLabel(task)}
                  </Text>
                </View>
                {!!task.license_plate && (
                  <Text style={[styles.queuePlateText, { color: theme.ink }]} numberOfLines={1}>
                    {task.license_plate}
                  </Text>
                )}
                {(task.status === 'PAUSED' || task.status === 'FINISHED' || task.status === 'CANCELLED') &&
                  renderStatusBadge(task.status)}
                {task.task_type === 'RECALL' && (
                  <View style={[styles.queueWarnPill, { backgroundColor: COLORS.warningSoft }]}>
                    <Ionicons name="warning-outline" size={11} color={COLORS.warning} accessible={false} />
                    <Text style={[styles.queueWarnText, { color: COLORS.warning }]}>Triệu hồi</Text>
                  </View>
                )}
                {task.job_card_status === 'WAITING_PARTS' && (
                  <View style={[styles.queueWarnPill, { backgroundColor: COLORS.warningSoft }]}>
                    <Ionicons name="cube-outline" size={11} color={COLORS.warning} accessible={false} />
                    <Text style={[styles.queueWarnText, { color: COLORS.warning }]}>Chờ phụ tùng</Text>
                  </View>
                )}
                {showApprovalTag && (
                  <View
                    style={[
                      styles.queueWarnPill,
                      task.approval_status === 'APPROVED'
                        ? { backgroundColor: COLORS.successSoft }
                        : task.approval_status === 'REJECTED'
                        ? { backgroundColor: COLORS.errorSoft }
                        : { backgroundColor: COLORS.warningSoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.queueWarnText,
                        task.approval_status === 'APPROVED'
                          ? { color: COLORS.success }
                          : task.approval_status === 'REJECTED'
                          ? { color: COLORS.error }
                          : { color: COLORS.warning },
                      ]}
                    >
                      {taskApprovalLabel(task.approval_status)}
                    </Text>
                  </View>
                )}
              </View>

              <Text
                accessibilityRole="header"
                style={[styles.queueTitle, { color: theme.ink }]}
                numberOfLines={isDetailsExpanded ? 3 : 1}
              >
                {task.task_name}
              </Text>

              <View style={styles.queueFooterMeta}>
                <Text style={[styles.queueMetaText, { color: theme.muted }]} numberOfLines={1}>
                  {queueMetaLine}
                </Text>
                <Ionicons
                  name={isDetailsExpanded ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color={theme.muted}
                  accessible={false}
                />
              </View>
            </TouchableOpacity>

            <View style={styles.queueActionCol}>
              {isUpdating ? (
                <View style={styles.queueBusyWrap}>
                  <ActivityIndicator size="small" color={theme.interactiveAccent} />
                </View>
              ) : isStartable ? (
                <MotionPressable
                  haptic="medium"
                  contentStyle={[styles.queueStartBtn, { backgroundColor: theme.primary }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${task.status === 'PAUSED' ? 'Tiếp tục' : 'Bắt đầu'} ${task.task_name}`}
                  onPress={() => {
                    hapticMedium();
                    void handleStatusChange(task, 'IN_PROGRESS');
                  }}
                >
                  <Ionicons name="play" size={13} color={COLORS.white} accessible={false} />
                  <Text style={styles.queueStartBtnText}>
                    {task.status === 'PAUSED' ? 'Tiếp tục' : 'Bắt đầu'}
                  </Text>
                </MotionPressable>
              ) : null}

              {intakeImages.length > 0 && (
                <TouchableOpacity
                  style={[styles.queuePhotoPill, { backgroundColor: theme.mist, borderColor: theme.line }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Xem ${intakeImages.length} ảnh tiếp nhận`}
                  onPress={() => openIntakeImageViewer(intakeImages, 0, task)}
                >
                  <Ionicons name="camera-outline" size={13} color={theme.primaryDark} accessible={false} />
                  <Text style={[styles.queuePhotoPillText, { color: theme.primaryDark }]}>
                    {intakeImages.length} ảnh
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {blockReason && task.status !== 'FINISHED' && (
            <View style={styles.queueBlockedNotice} accessibilityLiveRegion="polite">
              <Ionicons name="lock-closed-outline" size={14} color={COLORS.warning} accessible={false} />
              <Text style={styles.taskBlockedText}>{blockReason}</Text>
            </View>
          )}

          {isDetailsExpanded && (
            <View style={[styles.queueExpandedDrawer, { borderTopColor: theme.line }]}>
              <View style={[styles.workOrderGrid, { borderColor: theme.line }]}>
                <View style={styles.workOrderCell}>
                  <Text style={[styles.workOrderLabel, { color: theme.muted }]}>MÃ PHIẾU</Text>
                  <Text selectable style={[styles.workOrderValue, { color: theme.ink }]} numberOfLines={1}>
                    {task.job_card_number ?? task.job_card_id}
                  </Text>
                </View>
                <View style={[styles.workOrderDivider, { backgroundColor: theme.line }]} />
                <View style={styles.workOrderCellCompact}>
                  <Text style={[styles.workOrderLabel, { color: theme.muted }]}>ĐỊNH MỨC</Text>
                  <Text style={[styles.workOrderValue, { color: theme.ink }]}>
                    {task.standard_labor_hours?.toLocaleString('vi-VN') ?? '—'} giờ
                  </Text>
                </View>
              </View>

              {!!task.customer_name && (
                <Text style={[styles.vehicleMetaLine, { color: theme.primaryDark }]}>
                  Khách hàng: {task.customer_name}
                </Text>
              )}

              <View style={[styles.vinTelemetryBar, { borderBottomColor: theme.line }]}>
                <Text selectable style={[styles.vinTelemetryText, { color: theme.muted }]} numberOfLines={1}>
                  VIN · {task.vin ?? 'Đang cập nhật'}
                </Text>
                {task.operation_code && (
                  <Text selectable style={[styles.opCodeText, { color: theme.ink, backgroundColor: theme.mist2 }]} numberOfLines={1}>
                    {task.operation_code}
                  </Text>
                )}
              </View>

              {(task.mileage_at_intake !== undefined || task.fuel_level) && (
                <View style={styles.intakeMetaRow}>
                  {task.mileage_at_intake !== undefined && (
                    <View style={[styles.intakeMetaChip, { backgroundColor: theme.mist, borderColor: theme.line }]}>
                      <Ionicons name="speedometer-outline" size={14} color={theme.ink} accessible={false} />
                      <Text style={[styles.intakeMetaText, { color: theme.ink }]}>
                        ODO: {task.mileage_at_intake.toLocaleString('vi-VN')} km
                      </Text>
                    </View>
                  )}
                  {task.fuel_level && (
                    <View style={[styles.intakeMetaChip, { backgroundColor: theme.mist, borderColor: theme.line }]}>
                      <Ionicons name="water-outline" size={14} color={theme.ink} accessible={false} />
                      <Text style={[styles.intakeMetaText, { color: theme.ink }]}>
                        Nhiên liệu · {fuelLabel(task.fuel_level)}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {(task.notes || canEditTaskNotes(task)) && (
                <View style={[styles.techNotesBox, { backgroundColor: theme.soft, borderColor: theme.border }]}>
                  <View style={styles.techNotesHeader}>
                    <View style={styles.techNotesLabelRow}>
                      <Ionicons name="document-text-outline" size={14} color={theme.primaryDark} accessible={false} />
                      <Text style={[styles.techNotesLabel, { color: theme.primaryDark }]}>Ghi chú kỹ thuật</Text>
                    </View>
                    {canEditTaskNotes(task) && (
                      <TouchableOpacity
                        style={[styles.techNotesBtn, { borderColor: theme.accent }]}
                        onPress={() => openNotesModal(task)}
                        accessibilityRole="button"
                        accessibilityLabel={task.notes ? 'Chỉnh sửa ghi chú kỹ thuật' : 'Thêm ghi chú kỹ thuật'}
                      >
                        <Ionicons name="create-outline" size={14} color={theme.interactiveAccent} accessible={false} />
                        <Text style={[styles.techNotesBtnText, { color: theme.interactiveAccent }]}>
                          {task.notes ? 'Sửa ghi chú' : 'Ghi kết quả'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {task.notes ? (
                    <Text style={[styles.techNotesBody, { color: theme.ink }]}>{task.notes}</Text>
                  ) : (
                    <Text style={[styles.techNotesPlaceholder, { color: theme.muted }]}>
                      Chưa có kết quả kiểm tra hoặc ghi chú sửa chữa.
                    </Text>
                  )}
                </View>
              )}

              {intakeImages.length > 0 && (
                <View style={[styles.intakeGalleryBox, { backgroundColor: theme.mist, borderColor: theme.line }]}>
                  <View style={styles.intakeGalleryHeader}>
                    <View style={styles.intakeGalleryLeft}>
                      <Ionicons name="images-outline" size={14} color={theme.ink} accessible={false} />
                      <Text style={[styles.intakeGalleryTitle, { color: theme.ink }]}>
                        Ảnh tiếp nhận ({intakeImages.length})
                      </Text>
                    </View>
                    <Text style={[styles.intakeGalleryHint, { color: theme.muted }]}>Chạm để phóng to</Text>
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
                        accessibilityRole="button"
                        accessibilityLabel={`Xem ảnh tiếp nhận ${idx + 1} của ${intakeImages.length}`}
                        style={[styles.intakeThumbWrap, { borderColor: theme.line, backgroundColor: theme.mist }]}
                        onPress={() => openIntakeImageViewer(intakeImages, idx, task)}
                      >
                        <Image source={{ uri }} style={styles.intakeThumb} />
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              <View style={styles.timeRow}>
                <Text style={[styles.timeText, { color: theme.muted }]}>
                  Bắt đầu: <Text style={[styles.timeBold, { color: theme.ink }]}>{task.started_at || '--:--'}</Text>
                </Text>
                <Text style={[styles.timeText, { color: theme.muted }]}>
                  Kết thúc: <Text style={[styles.timeBold, { color: theme.ink }]}>{task.finished_at || '--:--'}</Text>
                </Text>
              </View>
            </View>
          )}
        </CardWrapper>
      </View>
    );
  };

  const listHeader = (
    <View>
      <StaffOverview
        title={techTab === 'ACTIVE' ? 'Việc được giao' : 'Lịch sử hoàn thành'}
        context="Kỹ thuật viên"
        status={socketLabel}
        scrollY={scrollY}
        canopyHeight={canopyHeight}
        onHeightMeasured={onCanopyHeightMeasured}
      >
        <TodaySummaryBar
          metrics={[
            {
              id: 'tech-waiting',
              label: 'Chờ nhận',
              value: countWaiting,
              icon: 'time-outline',
              tone: 'warning',
              active: techTab === 'ACTIVE' && filter === 'WAITING',
              onPress: () => handleKpiFilterPress('WAITING'),
            },
            {
              id: 'tech-progress',
              label: 'Đang sửa',
              value: countInProgress,
              icon: 'construct-outline',
              tone: 'brand',
              active: techTab === 'ACTIVE' && filter === 'IN_PROGRESS',
              onPress: () => handleKpiFilterPress('IN_PROGRESS'),
            },
            {
              id: 'tech-hours',
              label: 'Giờ định mức',
              value: `${totalLaborHours.toLocaleString('vi-VN')}h`,
              icon: 'speedometer-outline',
              tone: 'success',
              active: techTab === 'ACTIVE' && filter === 'ALL',
              onPress: () => handleKpiFilterPress('ALL'),
            },
          ]}
        />
      </StaffOverview>

      {showDevDispatchDemo && techTab === 'ACTIVE' && (
        <TouchableOpacity accessibilityRole="button" style={styles.textAction} onPress={handleSimulateRealtimeDispatch}>
          <Ionicons name="add-circle-outline" size={17} color={theme.primaryDark} accessible={false} />
          <Text style={[styles.actionLabel, { color: theme.primaryDark }]}>Thêm lệnh việc mẫu</Text>
        </TouchableOpacity>
      )}

      {techTab === 'ACTIVE' && (
        <SlidingSegmentControl
          options={filterTabs}
          activeKey={filter === 'FINISHED' ? 'ALL' : filter}
          onSelect={(nextKey) => changeFilter(filter === nextKey && nextKey !== 'ALL' ? 'ALL' : nextKey)}
          style={styles.filterSegment}
        />
      )}

      <View style={[styles.searchBarWrap, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }]}>
        <Ionicons name="search-outline" size={18} color={theme.muted} accessible={false} />
        <TextInput
          style={[styles.searchInput, { color: theme.ink }]}
          placeholder="Tìm khoang, biển số, dòng xe, VIN…"
          placeholderTextColor={theme.muted}
          value={searchQuery}
          onChangeText={(value) => {
            setSearchQuery(value);
            setTaskPage(0);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Tìm công việc theo khoang, biển số hoặc mã phiếu"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Xóa từ khóa tìm kiếm"
            onPress={() => {
              hapticSelection();
              setSearchQuery('');
              setTaskPage(0);
            }}
            style={styles.searchClearBtn}
          >
            <Ionicons name="close-circle" size={19} color={theme.muted} accessible={false} />
          </TouchableOpacity>
        )}
      </View>

      {loadError && (
        <View style={styles.loadNotice} accessibilityLiveRegion="polite">
          <Text style={[styles.emptyTitle, { color: theme.ink }]}>Chưa cập nhật được công việc</Text>
          <Text style={[styles.noticeText, { color: theme.muted }]}>{loadError}</Text>
          {tasks.length > 0 && <Text style={[styles.noticeText, { color: theme.muted }]}>Đang hiển thị danh sách đã tải trước đó.</Text>}
          <TouchableOpacity accessibilityRole="button" disabled={refreshing} style={styles.textAction} onPress={onRefresh}>
            <Text style={[styles.actionLabel, { color: theme.primaryDark }]}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  const techProfile = USE_IDENTITY_WORKSHOP ? identitySession.profile('TECHNICIAN') : null;
  const techAvatarInitials = staffInitials(
    techProfile?.displayName ?? techProfile?.username ?? '',
    'KT',
  );
  const techTitle = techTab === 'ACTIVE' ? 'Việc được giao' : 'Lịch sử hoàn thành';
  const techCompactSubtitle = `${countWaiting} chờ · ${countInProgress} đang sửa · ${totalLaborHours.toLocaleString('vi-VN')}h`;

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.safeArea, { backgroundColor: theme.canvas }]}>
      <AutomotiveBackdrop scrollY={scrollY} refreshing={refreshing} />
      <StaffHeader
        onOpenSecurity={() => setSecurityModalOpen(true)}
        staffInitials={techAvatarInitials}
        online={!loadError && (!useNativeWorkshopSocket || socketState === 'CONNECTED')}
        biometricActive={biometricActive}
        disabled={updatingId !== null}
        scrollY={scrollY}
        canopyHeight={canopyHeight}
        compactTitle={techTitle}
        compactSubtitle={techCompactSubtitle}
      />

      {realtimeToast && (
        <Animated.View
          style={[
            styles.toastBanner,
            SHADOWS.floating,
            {
              backgroundColor: theme.primary,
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
            <Ionicons name="flash" size={14} color={COLORS.white} accessible={false} />
          </View>
          <Text style={styles.toastText}>{realtimeToast}</Text>
        </Animated.View>
      )}

      {loading ? (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: dockBottomInset }]}
          showsVerticalScrollIndicator={false}
        >
          <StaffOverview title="Việc được giao" context="Kỹ thuật viên" status={socketLabel} />
          <DashboardSkeletonList variant="task" count={3} />
        </ScrollView>
      ) : (
        <DirectionalTabStage tabIndex={techTab === 'ACTIVE' ? 0 : 1} style={{ flex: 1 }}>
        <Reanimated.FlatList
          ref={scrollView}
          data={displayedTasks}
          keyExtractor={(item) => item.task_id}
          renderItem={renderTaskCard}
          extraData={`${theme.mode}:${theme.key}:${elapsedSeconds}:${updatingId ?? ''}:${filter}:${Object.keys(expandedTaskIds).filter((k) => expandedTaskIds[k]).join(',')}`}
          ListHeaderComponent={listHeader}
          onLayout={onScrollViewLayout}
          onContentSizeChange={onContentSizeChange}
          onScroll={onScroll}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            loadError ? undefined : (
              <EmptyStateCard
                illustration="workshop"
                title={
                  normalizedSearch
                    ? 'Không tìm thấy công việc phù hợp'
                    : techTab === 'HISTORY'
                    ? 'Chưa có hạng mục đã hoàn thành'
                    : countActive > 0
                    ? 'Không có việc ở trạng thái này'
                    : 'Tất cả khoang đã gọn việc'
                }
                description={
                  normalizedSearch
                    ? `Không có hạng mục nào khớp "${searchQuery.trim()}". Thử xóa bộ lọc hoặc tìm theo biển số khác.`
                    : techTab === 'HISTORY'
                    ? 'Các hạng mục hoàn tất sửa chữa trong ca sẽ xuất hiện tại đây.'
                    : countActive > 0
                    ? 'Chuyển sang mục Đang mở để xem toàn bộ việc chưa hoàn tất.'
                    : countFinished > 0
                    ? `Bạn đã hoàn thành ${countFinished.toLocaleString('vi-VN')} hạng mục. Mở tab Đã hoàn thành để tra lịch sử.`
                    : 'Khi Quản đốc phân công hạng mục vào khoang, công việc sẽ hiển thị ngay.'
                }
                actionLabel={
                  normalizedSearch
                    ? 'Xóa từ khóa'
                    : techTab === 'HISTORY'
                    ? 'Về khoang xưởng'
                    : countActive > 0
                    ? 'Xem việc đang mở'
                    : countFinished > 0
                    ? 'Xem lịch sử hoàn thành'
                    : undefined
                }
                actionIcon={
                  normalizedSearch
                    ? 'close-circle-outline'
                    : techTab === 'HISTORY'
                    ? 'construct-outline'
                    : countActive > 0
                    ? 'list-outline'
                    : 'checkmark-done-outline'
                }
                onAction={
                  normalizedSearch
                    ? () => {
                        setSearchQuery('');
                        setTaskPage(0);
                      }
                    : techTab === 'HISTORY'
                    ? () => switchTechTab('ACTIVE')
                    : countActive > 0
                    ? () => changeFilter('ALL')
                    : countFinished > 0
                    ? () => switchTechTab('HISTORY')
                    : undefined
                }
              />
            )
          }
          ListFooterComponent={
            (USE_WORKSHOP_TECH_API && pageCount > 1) || spacerHeight > 0 ? (
              <View>
                {USE_WORKSHOP_TECH_API && pageCount > 1 && (
                  <WorkshopTaskPager currentPage={currentPage} pageCount={pageCount} onChangePage={changePage} />
                )}
                {spacerHeight > 0 && <View style={{ height: spacerHeight }} />}
              </View>
            ) : undefined
          }
          contentContainerStyle={[styles.scrollContent, { paddingBottom: dockBottomInset }]}
          showsVerticalScrollIndicator={false}
          initialNumToRender={8}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[theme.interactiveAccent]}
              progressBackgroundColor={theme.surface}
              tintColor={theme.interactiveAccent}
              title="Đang làm mới công việc…"
              titleColor={theme.muted}
            />
          }
        />
        </DirectionalTabStage>
      )}

      <FloatingDock hiddenProgress={dockHidden}>
        <AnimatedDockTabs
          tabs={[
            { id: 'ACTIVE', label: 'Khoang xưởng', icon: 'construct-outline' },
            { id: 'HISTORY', label: 'Hoàn thành', icon: 'checkmark-done-outline' },
          ] as const}
          activeId={techTab}
          onSelect={switchTechTab}
        />
      </FloatingDock>

      <ImageViewer
        visible={viewerVisible}
        images={viewerImages}
        initialIndex={viewerIndex}
        title={viewerTitle}
        onClose={() => setViewerVisible(false)}
      />

      <Modal
        visible={Boolean(notesTask)}
        transparent
        animationType="fade"
        onRequestClose={closeNotesModal}
      >
        <KeyboardAvoidingView
          style={styles.notesBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={closeNotesModal} accessibilityLabel="Đóng hộp ghi chú" />
          <View style={[styles.notesModalCard, { borderColor: theme.line }]} accessibilityViewIsModal>
            <View style={styles.notesModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.notesModalTitle, { color: theme.ink }]}>Ghi chú kỹ thuật</Text>
                {!!notesTask && (
                  <Text style={[styles.notesModalSub, { color: theme.muted }]} numberOfLines={1}>
                    {notesTask.task_name}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                style={[styles.notesCloseBtn, { backgroundColor: theme.mist }]}
                onPress={closeNotesModal}
                disabled={savingNotes}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
              >
                <Ionicons name="close" size={20} color={theme.ink} />
              </TouchableOpacity>
            </View>

            {/* #6 Condition Grade Selector + 1-Tap Technical Note Templates */}
            <View style={styles.notesQuickSection}>
              <Text style={[styles.notesQuickLabel, { color: theme.muted }]}>Mức đánh giá tình trạng</Text>
              <View style={styles.gradeRow}>
                {([
                  { key: 'GOOD' as const, label: 'Đạt chuẩn', icon: 'checkmark-circle-outline' as const, bg: COLORS.successSoft, border: COLORS.success, color: COLORS.successStrong },
                  { key: 'WATCH' as const, label: 'Theo dõi', icon: 'alert-circle-outline' as const, bg: COLORS.warningSoft, border: COLORS.warning, color: COLORS.warning },
                  { key: 'REPLACE' as const, label: 'Nên thay', icon: 'warning-outline' as const, bg: COLORS.errorSoft, border: COLORS.error, color: COLORS.error },
                ]).map((g) => {
                  const active = notesGrade === g.key;
                  return (
                    <TouchableOpacity
                      key={g.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active, disabled: savingNotes }}
                      disabled={savingNotes}
                      onPress={() => applyTechGradePrefix(g.key)}
                      style={[
                        styles.gradeChip,
                        { backgroundColor: theme.mist, borderColor: theme.line },
                        active && { backgroundColor: g.bg, borderColor: g.border, borderWidth: 1.5 },
                      ]}
                    >
                      <Ionicons
                        name={g.icon}
                        size={14}
                        color={active ? g.color : theme.muted}
                        accessible={false}
                      />
                      <Text
                        style={[
                          styles.gradeChipText,
                          { color: active ? g.color : theme.muted },
                        ]}
                        numberOfLines={1}
                      >
                        {g.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.notesQuickLabel, { color: theme.muted, marginTop: 4 }]}>Mẫu ghi nhanh 1 chạm</Text>
              <View style={styles.templateWrap}>
                {[
                  'Đã thay dầu & lọc nhớt',
                  'Má phanh còn tốt',
                  'Cần báo cố vấn thay phụ tùng',
                  'Đã chạy thử ổn định',
                  'Đã vệ sinh khoang máy',
                ].map((tpl) => {
                  const active = notesDraft.toLowerCase().includes(tpl.toLowerCase());
                  return (
                    <TouchableOpacity
                      key={tpl}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active, disabled: savingNotes }}
                      disabled={savingNotes}
                      onPress={() => toggleTechTemplate(tpl)}
                      style={[
                        styles.templateChip,
                        { backgroundColor: theme.surface, borderColor: theme.line },
                        active && { backgroundColor: theme.soft, borderColor: theme.interactiveAccent },
                      ]}
                    >
                      <Ionicons
                        name={active ? 'checkmark' : 'add'}
                        size={13}
                        color={active ? theme.primaryDark : theme.muted}
                        accessible={false}
                      />
                      <Text
                        style={[
                          styles.templateChipText,
                          { color: active ? theme.primaryDark : theme.muted },
                        ]}
                      >
                        {tpl}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <TextInput
              style={[styles.notesInput, { backgroundColor: theme.mist, borderColor: theme.borderInput, color: theme.ink }]}
              multiline
              maxLength={4000}
              textAlignVertical="top"
              placeholder="Nhập kết quả kiểm tra, tình trạng linh kiện hoặc lưu ý bàn giao QC…"
              placeholderTextColor={theme.muted}
              value={notesDraft}
              onChangeText={setNotesDraft}
              editable={!savingNotes}
              accessibilityLabel="Nội dung ghi chú kỹ thuật"
            />
            <Text style={[styles.notesCounter, { color: theme.muted }]}>{notesDraft.trim().length}/4.000 ký tự</Text>
            {!!notesError && (
              <Text style={styles.notesErrorText} accessibilityLiveRegion="polite">
                {notesError}
              </Text>
            )}

            <View style={styles.notesModalActions}>
              <TouchableOpacity
                style={[styles.notesCancelBtn, { borderColor: theme.line, backgroundColor: theme.mist }]}
                onPress={closeNotesModal}
                disabled={savingNotes}
                accessibilityRole="button"
              >
                <Text style={[styles.notesCancelText, { color: theme.ink3 }]}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.notesSaveBtn, { backgroundColor: theme.primary }, savingNotes && { opacity: 0.6 }]}
                onPress={() => void handleSaveTaskNotes()}
                disabled={savingNotes}
                accessibilityRole="button"
                accessibilityState={{ busy: savingNotes, disabled: savingNotes }}
              >
                {savingNotes ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <Text style={styles.notesSaveText}>Lưu ghi chú</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <StaffSecuritySettingsModal
        visible={securityModalOpen}
        role="TECHNICIAN"
        identityMode={USE_IDENTITY_WORKSHOP}
        realtimeConnected={useNativeWorkshopSocket && socketState === 'CONNECTED'}
        pendingWorkItems={tasks
          .filter((item) => item.status === 'IN_PROGRESS' || item.status === 'PAUSED')
          .map((item) => ({
            id: `tech-task:${item.task_id}`,
            kind: 'task' as const,
            title: item.task_name,
            detail: `${bayLabel(item)} · ${item.status === 'IN_PROGRESS' ? 'Đang sửa chữa' : 'Tạm dừng'}`,
          }))}
        onClose={() => setSecurityModalOpen(false)}
        onStatusChange={setBiometricActive}
        onQuickLock={() => {
          socketService.disconnect();
          workshopTechnicianService.lockSession();
          router.replace('/?step=login' as Href);
        }}
        onSignOut={async () => {
          socketService.disconnect();
          await workshopTechnicianService.signOut();
          router.replace('/?step=login' as Href);
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = (COLORS: ThemedColors, theme: RoleThemePalette) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.canvas },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.peacock,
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
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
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
  textAction: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  actionLabel: { fontFamily: FONTS.bold, color: COLORS.peacockDark, fontSize: 13 },
  filterSegment: {
    marginBottom: SPACING.md,
  },

  // Tier 1: Fieldday Hero Active Card (IN_PROGRESS)
  heroTaskCard: {
    borderRadius: AUTOMOTIVE.panelRadius,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    overflow: 'hidden',
    position: 'relative',
    gap: 11,
  },
  heroBgLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  heroTopStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  heroLiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  heroLiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#6EE7B7',
  },
  heroLiveLabel: {
    flexShrink: 1,
    fontFamily: FONTS.extraBold,
    fontSize: 11.5,
    letterSpacing: 0.45,
    color: '#6EE7B7',
  },
  heroClockText: {
    fontFamily: FONTS.extraBold,
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    color: '#FDE68A',
  },
  heroIdentityRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  heroIdentityCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  heroTaskTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 19,
    lineHeight: 25,
    letterSpacing: -0.35,
    color: '#FFFFFF',
  },
  heroSubtitle: {
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
    color: 'rgba(255, 255, 255, 0.80)',
  },
  heroCustomerLine: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.72)',
  },
  heroMetaTagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  heroWarnPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(253, 230, 138, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(253, 230, 138, 0.35)',
  },
  heroWarnPillText: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    color: '#FDE68A',
  },
  heroInfoPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  heroInfoPillText: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    color: '#FFFFFF',
  },
  heroProgressTrack: {
    height: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    overflow: 'hidden',
  },
  heroProgressFill: {
    height: '100%',
    borderRadius: RADIUS.pill,
    backgroundColor: '#FDE68A',
  },
  heroNotePreview: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(0, 0, 0, 0.20)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  heroNotePreviewText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    lineHeight: 17,
    color: 'rgba(255, 255, 255, 0.92)',
  },
  heroUtilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroUtilityBtn: {
    flex: 1,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  heroUtilityCompactBtn: {
    flex: 0.72,
  },
  heroUtilityText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: '#FFFFFF',
  },
  heroDetailsDrawer: {
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.16)',
    gap: 8,
  },
  heroDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroDetailText: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.84)',
    fontVariant: ['tabular-nums'],
  },
  heroOpCodePill: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    color: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  heroDetailsChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  heroDetailMeta: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.82)',
  },
  heroThumbWrap: {
    width: 72,
    height: 72,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
  },
  heroBlockedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(0, 0, 0, 0.24)',
    borderWidth: 1,
    borderColor: 'rgba(253, 230, 138, 0.35)',
  },
  heroBlockedText: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 17,
    color: '#FDE68A',
  },
  heroActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  heroPauseBtn: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1.25,
    borderColor: 'rgba(253, 230, 138, 0.45)',
  },
  heroPauseBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: '#FDE68A',
  },

  // Tier 2: Compact Queue & History Cards
  queueSectionHeader: {
    paddingHorizontal: 2,
    paddingTop: 4,
    paddingBottom: 8,
  },
  queueSectionTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 11.5,
    letterSpacing: 0.65,
  },
  queueCard: {
    backgroundColor: COLORS.surfaceGlass,
    borderRadius: RADIUS.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.surfaceGlassBorder,
  },
  queueTopFlex: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  queueMainTap: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  queueBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  queueBayPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
  },
  queueBayText: {
    fontFamily: FONTS.extraBold,
    fontSize: 11.5,
    letterSpacing: 0.3,
    fontVariant: ['tabular-nums'],
  },
  queuePlateText: {
    fontFamily: FONTS.extraBold,
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
  },
  queueWarnPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  queueWarnText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  queueTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  queueFooterMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  queueMetaText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  queueActionCol: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
    flexShrink: 0,
  },
  queueBusyWrap: {
    minWidth: 82,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueStartBtn: {
    minHeight: 42,
    paddingHorizontal: 13,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  queueStartBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.white,
  },
  queuePhotoPill: {
    minHeight: 30,
    paddingHorizontal: 9,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  queuePhotoPillText: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  queueBlockedNotice: {
    marginTop: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.warningSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  queueExpandedDrawer: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },

  taskCard: {
    backgroundColor: COLORS.surfaceGlass,
    borderRadius: AUTOMOTIVE.panelRadius,
    padding: SPACING.lg,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.surfaceGlassBorder,
  },
  taskCardActive: {
    borderColor: COLORS.seaGlass,
    borderWidth: 1.5,
  },
  taskCardHighlighted: {
    borderColor: COLORS.peacockDark,
    borderWidth: 2,
  },
  cardTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  bayIdentityGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    flexShrink: 1,
  },
  bayTag: {
    backgroundColor: COLORS.seaGlassSoft,
    borderWidth: 1,
    borderColor: COLORS.seaGlass,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 8,
  },
  bayTagText: {
    fontFamily: FONTS.extraBold,
    color: COLORS.peacockDark,
    fontSize: 12,
    letterSpacing: 0.5,
    fontVariant: ['tabular-nums'],
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  badgeInProgress: {
    backgroundColor: COLORS.seaGlassSoft,
    borderColor: COLORS.seaGlass,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 0.2,
  },

  vehicleRow: {
    paddingBottom: SPACING.md,
  },
  taskHeading: {
    fontFamily: FONTS.extraBold,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.45,
    color: COLORS.ink,
  },
  vehicleMetaLine: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    color: COLORS.peacockDark,
    marginTop: 4,
  },
  plateText: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 4,
  },
  workOrderGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.line,
  },
  workOrderCell: {
    flex: 1.4,
    minWidth: 0,
    gap: 2,
  },
  workOrderCellCompact: {
    flex: 0.8,
    minWidth: 0,
    gap: 2,
  },
  workOrderDivider: {
    width: 1,
    backgroundColor: COLORS.line,
    marginHorizontal: SPACING.md,
  },
  workOrderLabel: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 0.6,
    color: COLORS.muted,
  },
  workOrderValue: {
    fontFamily: FONTS.extraBold,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
  },
  vinTelemetryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  vinTelemetryText: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 12,
    letterSpacing: 0.35,
    fontVariant: ['tabular-nums'],
    color: COLORS.muted,
  },
  opCodeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
    backgroundColor: COLORS.mist2,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },

  liveClockBox: {
    marginTop: SPACING.md,
    padding: 13,
    backgroundColor: COLORS.seaGlassSoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.seaGlassBorder,
  },
  liveClockTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 9,
  },
  liveClockLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveClockTitle: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 0.6,
    color: COLORS.muted,
  },
  liveClockValue: {
    fontFamily: FONTS.extraBold,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
  },
  liveClockTrack: {
    height: 6,
    backgroundColor: COLORS.mist2,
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
    fontSize: 12,
    color: COLORS.text,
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
    fontFamily: FONTS.medium,
    fontSize: 12,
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

  techNotesBox: {
    marginTop: SPACING.md,
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.seaGlassSoft,
    borderWidth: 1,
    borderColor: COLORS.seaGlassBorder,
    gap: 6,
  },
  techNotesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  techNotesLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  techNotesLabel: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.peacockDark,
  },
  techNotesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.seaGlass,
  },
  techNotesBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.peacockDark,
  },
  techNotesBody: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.ink,
  },
  techNotesPlaceholder: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.muted,
  },
  notesBackdrop: {
    flex: 1,
    backgroundColor: COLORS.backdrop,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  notesModalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.modal,
    padding: SPACING.lg,
    gap: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.line,
    ...SHADOWS.modal,
  },
  notesModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  notesModalTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 18,
    color: COLORS.ink,
  },
  notesModalSub: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 2,
  },
  detailsDrawerWrap: {
    marginTop: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  detailsToggleBtn: {
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  detailsToggleCopy: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailsToggleText: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
  },
  detailsDrawerBody: {
    borderTopWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  notesCloseBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notesInput: {
    minHeight: 112,
    maxHeight: 200,
    backgroundColor: COLORS.inputBg,
    borderWidth: 1.25,
    borderColor: COLORS.borderInput,
    borderRadius: RADIUS.md,
    padding: 12,
    fontFamily: FONTS.medium,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.ink,
  },
  notesCounter: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.muted,
    textAlign: 'right',
    marginTop: -6,
  },
  notesErrorText: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    color: COLORS.error,
    marginTop: -2,
  },
  notesModalActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  notesCancelBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notesCancelText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.ink3,
  },
  notesSaveBtn: {
    flex: 1.4,
    minHeight: 46,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.peacock,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notesSaveText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.white,
  },
  timeRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 6,
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    paddingHorizontal: 4,
  },
  timeText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.muted },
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
    minHeight: 50,
    flexDirection: 'row',
    gap: 5,
    borderWidth: 1.5,
    borderColor: COLORS.warningBright,
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.warningSoft,
    paddingHorizontal: 10,
  },
  focusBannerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: SPACING.sm,
  },
  focusBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  focusLiveDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
  },
  focusBannerText: {
    fontFamily: FONTS.extraBold,
    fontSize: 12,
    letterSpacing: 0.4,
    flexShrink: 1,
  },
  focusBannerTime: {
    fontFamily: FONTS.extraBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  notesQuickSection: {
    gap: 6,
  },
  notesQuickLabel: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  gradeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  gradeChip: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
  },
  gradeChipText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  templateWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  templateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  templateChipText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
  },
  pauseBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.warning,
    fontSize: 13,
  },
  finishBtn: {
    flex: 1.5,
    minHeight: 46,
    backgroundColor: theme.isDark ? theme.successBg : COLORS.successStrong,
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

  emptyBox: { padding: SPACING.xxl, alignItems: 'center', gap: 10, backgroundColor: COLORS.surfaceGlass,
    borderRadius: RADIUS.card, borderColor: COLORS.surfaceGlassBorder, borderWidth: 1 },
  emptyTitle: { fontFamily: FONTS.bold, fontSize: 17, lineHeight: 24, color: COLORS.navy },
  loadNotice: {
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    gap: 6,
    backgroundColor: COLORS.warningSoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.warningBg,
  },
  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surfaceGlass,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.surfaceGlassBorder,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    minHeight: 48,
    marginBottom: SPACING.md,
    ...SHADOWS.card,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONTS.medium,
    fontSize: 13.5,
    color: COLORS.ink,
    paddingVertical: 10,
  },
  searchClearBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeText: { fontFamily: FONTS.medium, fontSize: 14, lineHeight: 20, color: COLORS.muted },
  emptyText: {
    fontFamily: FONTS.medium,
    color: COLORS.muted,
    fontSize: 14,
    textAlign: 'center',
  },
  taskMetaTagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: SPACING.sm,
  },
  taskMetaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  taskMetaPillText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  techTabBar: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.xs,
  },
  techTabItem: {
    flex: 1,
    minHeight: 58,
    gap: 3,
    paddingVertical: SPACING.xs,
    paddingHorizontal: 2,
    alignItems: 'center',
  },
  techTabIcon: {
    minWidth: 44,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
  },
  techTabIconActive: {
    backgroundColor: theme.badgeBg,
  },
  techTabText: {
    textAlign: 'center',
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 16,
    color: theme.muted,
  },
  techTabTextActive: {
    color: theme.ink,
    fontFamily: FONTS.bold,
  },
  canopyReloadBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.seaGlassSoft,
    borderWidth: 1,
    borderColor: COLORS.seaGlassBorder,
  },
  canopyReloadText: {
    fontFamily: FONTS.bold,
    color: COLORS.peacockDark,
    fontSize: 12,
  },
  taskBlockedNotice: {
    marginTop: 12,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.warningSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  taskBlockedText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.warning,
  },
});
