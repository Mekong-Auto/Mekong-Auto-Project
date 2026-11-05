// src/app/technician/dashboard.tsx
import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { JobTask, JobTaskStatus } from '../../types/database';
import { workshopService } from '../../services/workshopService';

type FilterType = 'ALL' | 'WAITING' | 'IN_PROGRESS' | 'FINISHED';

export default function TechnicianDashboardScreen() {
  const router = useRouter();
  const [tasks, setTasks] = useState<JobTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterType>('ALL');

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const data = await workshopService.getTechnicianTasks();
      setTasks(data);
    } catch (error) {
      Alert.alert('Lỗi', 'Không thể tải danh sách công việc khoang xưởng.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  const handleStatusChange = async (task: JobTask, nextStatus: JobTaskStatus) => {
    setUpdatingId(task.task_id);
    try {
      await workshopService.updateTaskStatus(task.task_id, task.job_card_id, nextStatus);
      await fetchTasks();

      if (nextStatus === 'FINISHED') {
        Alert.alert(
          'Hoàn thành hạng mục',
          `Đã đồng bộ trạng thái HOÀN THÀNH cho xe ${task.license_plate} (${task.job_card_number}) lên bảng Kanban xưởng và chuyển sang chờ Quản đốc nghiệm thu (QC_PENDING).`
        );
      }
    } catch (error) {
      Alert.alert('Lỗi', 'Không thể cập nhật trạng thái công việc.');
    } finally {
      setUpdatingId(null);
    }
  };

  // Phân loại số lượng theo đúng 3 nhóm trạng thái
  const isWaiting = (s: JobTaskStatus) => s === 'DISPATCHED' || s === 'PENDING';
  const isWorking = (s: JobTaskStatus) => s === 'IN_PROGRESS' || s === 'PAUSED';
  const isDone = (s: JobTaskStatus) => s === 'FINISHED';

  const countWaiting = tasks.filter((t) => isWaiting(t.status)).length;
  const countInProgress = tasks.filter((t) => isWorking(t.status)).length;
  const countFinished = tasks.filter((t) => isDone(t.status)).length;

  // Lọc danh sách theo ô hoặc tab người dùng bấm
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
          <View style={[styles.badge, { backgroundColor: '#DBEAFE' }]}>
            <Text style={[styles.badgeText, { color: '#1D4ED8' }]}>● ĐANG SỬA CHỮA</Text>
          </View>
        );
      case 'PAUSED':
        return (
          <View style={[styles.badge, { backgroundColor: '#FEF3C7' }]}>
            <Text style={[styles.badgeText, { color: '#B45309' }]}>⏸ TẠM DỪNG</Text>
          </View>
        );
      case 'FINISHED':
        return (
          <View style={[styles.badge, { backgroundColor: '#DCFCE7' }]}>
            <Text style={[styles.badgeText, { color: '#15803D' }]}>✓ ĐÃ XONG (CHỜ QC)</Text>
          </View>
        );
      default:
        return (
          <View style={[styles.badge, { backgroundColor: '#F1F5F9' }]}>
            <Text style={[styles.badgeText, { color: '#475569' }]}>⏳ CHỜ NHẬN VIỆC</Text>
          </View>
        );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.brandText}>🛞 MekongAuto</Text>
          <Text style={styles.roleBadge}>TECHNICIAN • ĐIỀU PHỐI 25 KHOANG XƯỞNG</Text>
        </View>
        <TouchableOpacity style={styles.logoutBtn} onPress={() => router.replace('/')}>
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* 3 Ô THỐNG KÊ BẤM ĐƯỢC TRỰC TIẾP ĐỂ LỌC */}
        <View style={styles.statsRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.statBox,
              filter === 'WAITING' && styles.statBoxActiveDark,
            ]}
            onPress={() => setFilter(filter === 'WAITING' ? 'ALL' : 'WAITING')}
          >
            <Text style={styles.statNumber}>{countWaiting}</Text>
            <Text
              style={[
                styles.statLabel,
                filter === 'WAITING' && { color: '#111', fontWeight: '700' },
              ]}
            >
              Chờ làm
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.statBox,
              filter === 'IN_PROGRESS' && styles.statBoxActiveBlue,
            ]}
            onPress={() => setFilter(filter === 'IN_PROGRESS' ? 'ALL' : 'IN_PROGRESS')}
          >
            <Text style={[styles.statNumber, { color: '#1A56DB' }]}>{countInProgress}</Text>
            <Text
              style={[
                styles.statLabel,
                { color: '#1A56DB' },
                filter === 'IN_PROGRESS' && { fontWeight: '800' },
              ]}
            >
              Đang thực hiện
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.statBox,
              filter === 'FINISHED' && styles.statBoxActiveGreen,
            ]}
            onPress={() => setFilter(filter === 'FINISHED' ? 'ALL' : 'FINISHED')}
          >
            <Text style={[styles.statNumber, { color: '#15803D' }]}>{countFinished}</Text>
            <Text
              style={[
                styles.statLabel,
                { color: '#15803D' },
                filter === 'FINISHED' && { fontWeight: '800' },
              ]}
            >
              Hoàn thành
            </Text>
          </TouchableOpacity>
        </View>

        {/* THANH TAB BỘ LỌC ĐỒNG BỘ VỚI 3 Ô PHÍA TRÊN */}
        <View style={styles.filterRow}>
          {[
            { key: 'ALL', label: `Tất cả (${tasks.length})` },
            { key: 'WAITING', label: `Chờ làm (${countWaiting})` },
            { key: 'IN_PROGRESS', label: `Đang sửa (${countInProgress})` },
            { key: 'FINISHED', label: `Đã xong (${countFinished})` },
          ].map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.filterTab, filter === tab.key && styles.filterTabActive]}
              onPress={() => setFilter(tab.key as FilterType)}
            >
              <Text style={[styles.filterTabText, filter === tab.key && styles.filterTabTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* DANH SÁCH LỆNH SỬA CHỮA TẠI KHOANG */}
        {loading ? (
          <ActivityIndicator size="large" color="#1A56DB" style={{ marginTop: 40 }} />
        ) : filteredTasks.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>Không có hạng mục công việc nào trong mục này.</Text>
          </View>
        ) : (
          filteredTasks.map((task) => {
            const isUpdating = updatingId === task.task_id;
            return (
              <View key={task.task_id} style={styles.taskCard}>
                {/* Dòng trên: Khoang xưởng & Trạng thái */}
                <View style={styles.cardTopRow}>
                  <View style={styles.bayTag}>
                    <Text style={styles.bayTagText}>🔧 {task.bay_number}</Text>
                  </View>
                  {renderStatusBadge(task.status)}
                </View>

                {/* Thông tin Xe & Job Card */}
                <View style={styles.vehicleRow}>
                  <View>
                    <Text style={styles.plateText}>{task.license_plate}</Text>
                    <Text style={styles.vinSubText}>VIN: {task.vin}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.jcNumber}>{task.job_card_number}</Text>
                    <Text style={styles.laborHours}>Định mức: {task.standard_labor_hours} giờ</Text>
                  </View>
                </View>

                {/* Nội dung công việc kỹ thuật */}
                <View style={styles.taskDescBox}>
                  <Text style={styles.taskDescLabel}>Hạng mục công việc được giao:</Text>
                  <Text style={styles.taskDescText}>{task.task_name}</Text>
                </View>

                {/* Thời gian thực thi */}
                <View style={styles.timeRow}>
                  <Text style={styles.timeText}>
                    🕒 Bắt đầu: <Text style={styles.timeBold}>{task.started_at || '--:--'}</Text>
                  </Text>
                  <Text style={styles.timeText}>
                    🏁 Kết thúc: <Text style={styles.timeBold}>{task.finished_at || '--:--'}</Text>
                  </Text>
                </View>

                {/* CÁC NÚT BẤM CHUYỂN TRẠNG THÁI REALTIME (WebSocket /ws/service-progress) */}
                {isUpdating ? (
                  <ActivityIndicator color="#1A56DB" style={{ marginTop: 12 }} />
                ) : (
                  <View style={styles.actionRow}>
                    {(task.status === 'DISPATCHED' ||
                      task.status === 'PENDING' ||
                      task.status === 'PAUSED') && (
                      <TouchableOpacity
                        style={styles.startBtn}
                        onPress={() => handleStatusChange(task, 'IN_PROGRESS')}
                      >
                        <Text style={styles.startBtnText}>
                          ▶ {task.status === 'PAUSED' ? 'Tiếp tục sửa chữa' : 'Bắt đầu thực hiện'}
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
                          <Text style={styles.finishBtnText}>✓ Hoàn thành (Chuyển QC)</Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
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
  roleBadge: { fontSize: 11, fontWeight: '700', color: '#15803D', marginTop: 2 },
  logoutBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F1F2F6',
  },
  logoutText: { fontSize: 12, fontWeight: '600', color: '#333' },

  scrollContent: { padding: 16, paddingBottom: 40 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  statBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#ECEEF2',
  },
  statBoxActiveDark: { borderColor: '#111111', backgroundColor: '#F1F5F9' },
  statBoxActiveBlue: { borderColor: '#1A56DB', backgroundColor: '#EFF6FF' },
  statBoxActiveGreen: { borderColor: '#15803D', backgroundColor: '#F0FDF4' },
  statNumber: { fontSize: 22, fontWeight: '800', color: '#111' },
  statLabel: { fontSize: 12, color: '#64748B', marginTop: 2, fontWeight: '600' },

  filterRow: { flexDirection: 'row', gap: 6, marginBottom: 16 },
  filterTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
  },
  filterTabActive: { backgroundColor: '#111111' },
  filterTabText: { fontSize: 11, fontWeight: '600', color: '#475569' },
  filterTabTextActive: { color: '#FFFFFF' },

  taskCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#ECEEF2',
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  bayTag: {
    backgroundColor: '#111111',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  bayTagText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  badgeText: { fontSize: 11, fontWeight: '800' },

  vehicleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  plateText: { fontSize: 18, fontWeight: '800', color: '#1A56DB' },
  vinSubText: { fontSize: 12, color: '#64748B', fontWeight: '600', marginTop: 2 },
  jcNumber: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
  laborHours: { fontSize: 12, color: '#64748B', marginTop: 2 },

  taskDescBox: {
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 10,
    marginTop: 12,
  },
  taskDescLabel: { fontSize: 11, fontWeight: '700', color: '#64748B', marginBottom: 4 },
  taskDescText: { fontSize: 14, fontWeight: '600', color: '#1E293B', lineHeight: 20 },

  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingHorizontal: 4,
  },
  timeText: { fontSize: 12, color: '#64748B' },
  timeBold: { fontWeight: '700', color: '#1E293B' },

  actionRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  startBtn: {
    flex: 1,
    height: 46,
    backgroundColor: '#1A56DB',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  startBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  pauseBtn: {
    flex: 1,
    height: 46,
    borderWidth: 1.5,
    borderColor: '#D97706',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
  },
  pauseBtnText: { color: '#B45309', fontSize: 13, fontWeight: '700' },
  finishBtn: {
    flex: 1.5,
    height: 46,
    backgroundColor: '#15803D',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  finishBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },

  emptyBox: { padding: 32, alignItems: 'center' },
  emptyText: { color: '#64748B', fontSize: 14 },
});