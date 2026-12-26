import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard, Linking, Platform, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import Animated, { type ScrollHandlerProcessed, type SharedValue } from 'react-native-reanimated';
import { ApiRequestError, USE_MOCK_API } from '../services/axiosClient';
import { salesService, type SalesCustomerSort } from '../services/salesService';
import { AUTOMOTIVE, COLORS, RADIUS, SPACING, STAFF_CONTENT, TYPOGRAPHY } from '../theme/tokens';
import { type DockScrollSlackBridge, useDockBottomInset } from './AutomotiveSurface';
import { MotionPressable, SkeletonBox } from './MotionPrimitives';
import { PaginationBar } from './PaginationBar';
import { StaffOverview, useCanopyScrollSlack } from './StaffShell';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { hapticSelection } from '../utils/haptics';

type Query = { text: string; page: number; sort: SalesCustomerSort };
type LoadState<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; message: string; retryable: boolean };

function useCustomerRequest<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [result, setResult] = useState<LoadState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ status: 'ready', data });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const status = error instanceof ApiRequestError ? error.status : 0;
        const message = status === 401 ? 'Phiên Sales đã hết hạn. Hãy đăng nhập lại.'
          : status === 403 ? 'Tài khoản chưa có quyền xem hồ sơ khách hàng.'
          : status === 404 ? 'Hồ sơ không còn khả dụng. Hãy quay về danh sách để kiểm tra.'
          : 'Chưa tải được thông tin khách hàng. Kiểm tra kết nối rồi thử lại.';
        setResult({ status: 'error', message, retryable: ![401, 403, 404].includes(status) });
      },
    );
    return () => controller.abort();
  }, [attempt, load]);

  return {
    result,
    retry: () => {
      setResult({ status: 'loading' });
      setAttempt((current) => current + 1);
    },
  };
}

function DirectoryStatus({
  state, onRetry,
}: {
  state: Exclude<LoadState<unknown>, { status: 'ready' }>;
  onRetry: () => void;
}) {
  const theme = useRoleTheme();
  if (state.status === 'loading') {
    return (
      <View style={[styles.panel, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }]} accessibilityRole="progressbar" accessibilityLabel="Đang tải khách hàng">
        <SkeletonBox width="45%" height={20} radius={RADIUS.sm} />
        <SkeletonBox height={58} radius={RADIUS.md} style={{ marginTop: 8 }} />
        <SkeletonBox height={58} radius={RADIUS.md} style={{ marginTop: 6 }} />
        <SkeletonBox height={58} radius={RADIUS.md} style={{ marginTop: 6 }} />
      </View>
    );
  }
  return (
    <View style={[styles.panel, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }]} accessibilityLiveRegion="polite">
      <Text style={[styles.support, { color: theme.muted }]}>{state.message}</Text>
      {state.retryable && (
        <Pressable accessibilityRole="button" style={styles.textButton} onPress={onRetry}>
          <Text style={[styles.link, { color: theme.interactiveAccent }]}>Thử lại</Text>
        </Pressable>
      )}
    </View>
  );
}

function CustomerResults({
  query, onPage, onOpen, onClear,
}: {
  query: Query;
  onPage: (page: number) => void;
  onOpen: (id: string) => void;
  onClear: () => void;
}) {
  const theme = useRoleTheme();
  const { text, page, sort } = query;
  const load = useCallback((signal: AbortSignal) => salesService.listCustomers(text, page, sort, signal), [text, page, sort]);
  const { result, retry } = useCustomerRequest(load);
  if (result.status !== 'ready') return <DirectoryStatus state={result} onRetry={retry} />;

  const { customers, total, totalPages } = result.data;
  return (
    <View style={[styles.panel, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }]}>
      <Text style={[styles.sectionTitle, { color: theme.ink }]} accessibilityRole="header" accessibilityLiveRegion="polite">
        {total ? `${total.toLocaleString('vi-VN')} khách hàng` : 'Chưa tìm thấy khách hàng'}
      </Text>
      {customers.length === 0 && (
        <Text style={[styles.support, { color: theme.muted }]}>{text
          ? 'Thử nhập một phần tên hoặc kiểm tra lại số điện thoại, email.'
          : total ? 'Trang này đã trống. Chọn trang trước để xem kết quả.'
          : 'Danh sách khách hàng đang trống.'}</Text>
      )}
      {customers.length === 0 && text !== '' && (
        <Pressable accessibilityRole="button" style={styles.textButton} onPress={onClear}>
          <Text style={[styles.link, { color: theme.interactiveAccent }]}>Xem tất cả khách hàng</Text>
        </Pressable>
      )}
      {customers.map((customer) => (
        <Pressable
          key={customer.id}
          accessibilityRole="button"
          accessibilityLabel={`Xem hồ sơ ${customer.fullName}`}
          style={({ pressed }) => [styles.customerRow, { borderTopColor: theme.line }, pressed && { backgroundColor: theme.soft }]}
          onPress={() => onOpen(customer.id)}
        >
          <View style={styles.rowCopy}>
            <Text style={[styles.customerName, { color: theme.ink }]}>{customer.fullName}</Text>
            <Text style={[styles.support, { color: theme.muted }]}>{customer.phone || customer.email || 'Chưa có liên hệ'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.muted} />
        </Pressable>
      ))}
      {(totalPages > 1 || page > 1) && (
        <PaginationBar
          page={page}
          totalPages={Math.max(totalPages, page)}
          onChangePage={onPage}
        />
      )}
    </View>
  );
}

function CustomerDetail({
  id,
  onBack,
  onCreateLeadForCustomer,
}: {
  id: string;
  onBack: () => void;
  onCreateLeadForCustomer?: (customer: { fullName: string; phone?: string; email?: string }) => void;
}) {
  const theme = useRoleTheme();
  const load = useCallback((signal: AbortSignal) => salesService.getCustomer(id, signal), [id]);
  const { result, retry } = useCustomerRequest(load);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Về danh sách khách hàng" style={styles.textButton} onPress={onBack}>
        <Ionicons name="chevron-back" size={18} color={theme.interactiveAccent} />
        <Text style={[styles.link, { color: theme.interactiveAccent }]}>Về danh sách</Text>
      </Pressable>
      {result.status === 'ready' ? (
        <View style={[styles.panel, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }]}>
          <Text style={[styles.sectionTitle, { color: theme.ink }]} accessibilityRole="header">{result.data.fullName}</Text>
          <View style={[styles.detailRow, { borderTopColor: theme.line }]}>
            <Text style={[styles.support, { color: theme.muted }]}>Điện thoại</Text>
            <Text selectable style={[styles.contactValue, { color: theme.ink }]}>{result.data.phone || 'Chưa có'}</Text>
          </View>
          <View style={[styles.detailRow, { borderTopColor: theme.line }]}>
            <Text style={[styles.support, { color: theme.muted }]}>Email</Text>
            <Text selectable style={[styles.contactValue, { color: theme.ink }]}>{result.data.email || 'Chưa có'}</Text>
          </View>

          {(result.data.phone || result.data.email || onCreateLeadForCustomer) && (
            <View style={[styles.quickActionsWrap, { borderTopColor: theme.line }]}>
              <View style={styles.quickActionRow}>
                {!!result.data.phone && (
                  <TouchableOpacity
                    style={[styles.quickActionBtn, { backgroundColor: theme.soft, borderColor: theme.accent }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Gọi điện cho ${result.data.fullName}`}
                    onPress={() => {
                      hapticSelection();
                      void Linking.openURL(`tel:${result.data.phone}`).catch(() => {});
                    }}
                  >
                    <Ionicons name="call-outline" size={16} color={theme.primaryDark} accessible={false} />
                    <Text style={[styles.quickActionText, { color: theme.primaryDark }]}>Gọi điện</Text>
                  </TouchableOpacity>
                )}
                {!!result.data.email && (
                  <TouchableOpacity
                    style={[styles.quickActionBtn, { backgroundColor: theme.mist, borderColor: theme.line }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Gửi email cho ${result.data.fullName}`}
                    onPress={() => {
                      hapticSelection();
                      void Linking.openURL(`mailto:${result.data.email}`).catch(() => {});
                    }}
                  >
                    <Ionicons name="mail-outline" size={16} color={theme.ink} accessible={false} />
                    <Text style={[styles.quickActionText, { color: theme.ink }]}>Gửi email</Text>
                  </TouchableOpacity>
                )}
              </View>
              {onCreateLeadForCustomer && (
                <MotionPressable
                  haptic="medium"
                  contentStyle={[styles.createLeadCta, { backgroundColor: theme.primary }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Tạo khách hàng tiềm năng cho ${result.data.fullName}`}
                  onPress={() =>
                    onCreateLeadForCustomer({
                      fullName: result.data.fullName,
                      phone: result.data.phone ?? undefined,
                      email: result.data.email ?? undefined,
                    })
                  }
                >
                  <Ionicons name="person-add-outline" size={16} color={COLORS.white} accessible={false} />
                  <Text style={styles.createLeadCtaText}>Tạo Lead cho khách này</Text>
                </MotionPressable>
              )}
            </View>
          )}
        </View>
      ) : <DirectoryStatus state={result} onRetry={retry} />}
    </>
  );
}

export function SalesCustomerDirectory({
  scrollY,
  canopyHeight,
  dockSlackBridge,
  onScroll,
  onCreateLeadForCustomer,
}: {
  scrollY?: SharedValue<number>;
  canopyHeight?: SharedValue<number>;
  dockSlackBridge?: DockScrollSlackBridge;
  onScroll?: ScrollHandlerProcessed<Record<string, unknown>>;
  onCreateLeadForCustomer?: (customer: { fullName: string; phone?: string; email?: string }) => void;
} = {}) {
  const theme = useRoleTheme();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState<Query>({ text: '', page: 1, sort: 'createdAt,desc' });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dockBottomInset = useDockBottomInset();
  const scroll = useRef<ComponentRef<typeof Animated.ScrollView>>(null);
  const {
    spacerHeight,
    onScrollViewLayout,
    onContentSizeChange,
    onCanopyHeightMeasured,
  } = useCanopyScrollSlack(canopyHeight, dockSlackBridge);

  function search(text: string) {
    Keyboard.dismiss();
    setQuery((current) => ({ ...current, text: text.trim(), page: 1 }));
  }

  function clear() {
    setInput('');
    search('');
  }

  function changePage(page: number) {
    setQuery((current) => ({ ...current, page }));
    scroll.current?.scrollTo({ y: 0, animated: true });
  }

  function openCustomer(id: string | null) {
    Keyboard.dismiss();
    setSelectedId(id);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  return (
    <Animated.ScrollView
      ref={scroll}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dockBottomInset }]}
      onLayout={onScrollViewLayout}
      onContentSizeChange={onContentSizeChange}
      onScroll={onScroll}
      scrollEventThrottle={16}
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      keyboardShouldPersistTaps="handled"
    >
      <StaffOverview
        title={selectedId ? 'Hồ sơ khách hàng' : 'Khách hàng'}
        context="Tư vấn bán hàng"
        status={USE_MOCK_API ? 'Dữ liệu mẫu' : undefined}
        scrollY={scrollY}
        canopyHeight={canopyHeight}
        onHeightMeasured={onCanopyHeightMeasured}
      />
      {selectedId ? (
        <CustomerDetail
          key={selectedId}
          id={selectedId}
          onBack={() => openCustomer(null)}
          onCreateLeadForCustomer={onCreateLeadForCustomer}
        />
      ) : (
        <>
          <View style={[styles.searchBar, { backgroundColor: theme.cardGlass, borderColor: theme.border }]}>
            <TextInput style={[styles.input, { color: theme.ink }]} accessibilityLabel="Tìm theo tên, số điện thoại hoặc email"
              placeholder="Tên, điện thoại hoặc email" placeholderTextColor={theme.muted}
              autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={120}
              value={input} onChangeText={setInput} returnKeyType="search" onSubmitEditing={() => search(input)} />
            {input !== '' && (
              <Pressable accessibilityRole="button" accessibilityLabel="Xóa từ khóa" style={styles.iconButton} onPress={clear}>
                <Ionicons name="close" size={18} color={theme.muted} />
              </Pressable>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel="Tìm khách hàng"
              style={[styles.iconButton, styles.submit, { backgroundColor: theme.primary }]} onPress={() => search(input)}>
              <Ionicons name="search-outline" size={21} color={COLORS.white} />
            </Pressable>
          </View>
          <View style={styles.sortRow} accessibilityLabel="Sắp xếp khách hàng">
            {([
              ['createdAt,desc', 'Mới nhất'],
              ['fullName,asc', 'Tên A–Z'],
            ] as const).map(([sort, label]) => (
              <Pressable key={sort} accessibilityRole="button" accessibilityState={{ selected: sort === query.sort }}
                style={[
                  styles.textButton,
                  styles.sort,
                  { borderColor: theme.border, backgroundColor: theme.cardGlass },
                  sort === query.sort && [styles.selected, { borderColor: theme.accent, backgroundColor: theme.soft }],
                ]}
                onPress={() => setQuery((current) => ({ ...current, sort, page: 1 }))}>
                <Text style={sort === query.sort ? [styles.link, { color: theme.primaryDark }] : [styles.support, { color: theme.muted }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <CustomerResults key={JSON.stringify(query)} query={query} onOpen={openCustomer} onClear={clear} onPage={changePage} />
        </>
      )}
      {spacerHeight > 0 && <View style={{ height: spacerHeight }} />}
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { ...STAFF_CONTENT, padding: SPACING.lg, paddingBottom: SPACING.xxl },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: AUTOMOTIVE.glass,
    borderWidth: 1, borderColor: AUTOMOTIVE.border, borderRadius: RADIUS.lg,
  },
  input: { ...TYPOGRAPHY.body, minHeight: 50, flex: 1, minWidth: 0, paddingHorizontal: SPACING.md, color: COLORS.text },
  iconButton: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center' },
  submit: { margin: 3, backgroundColor: COLORS.brand700, borderRadius: RADIUS.sm },
  sortRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, marginVertical: SPACING.md },
  sort: { borderColor: AUTOMOTIVE.border, borderWidth: 1, backgroundColor: AUTOMOTIVE.glass, borderRadius: RADIUS.md },
  selected: { borderColor: COLORS.seaGlass, borderWidth: 1.5, backgroundColor: COLORS.seaGlassSoft },
  panel: {
    padding: SPACING.lg, backgroundColor: COLORS.surfaceGlass, borderWidth: 1,
    borderColor: COLORS.surfaceGlassBorder, borderRadius: AUTOMOTIVE.panelRadius, gap: SPACING.xs,
  },
  sectionTitle: { ...TYPOGRAPHY.h2, color: AUTOMOTIVE.midnight, marginBottom: SPACING.sm },
  support: { ...TYPOGRAPHY.body, color: COLORS.muted },
  customerRow: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, minHeight: 68,
    paddingVertical: SPACING.sm, borderTopColor: COLORS.line, borderTopWidth: 1,
  },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  customerName: { ...TYPOGRAPHY.h3, color: COLORS.navy },
  pressed: { backgroundColor: AUTOMOTIVE.active },
  textButton: {
    minHeight: 48, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center',
    gap: SPACING.xs, paddingHorizontal: SPACING.sm, paddingVertical: SPACING.xs,
  },
  link: { ...TYPOGRAPHY.bodyBold, color: COLORS.peacock },
  detailRow: { borderTopColor: COLORS.line, borderTopWidth: 1, paddingVertical: SPACING.sm, gap: SPACING.xs },
  contactValue: { ...TYPOGRAPHY.bodyBold, color: COLORS.text, fontVariant: ['tabular-nums'] },
  quickActionsWrap: { borderTopWidth: 1, paddingTop: SPACING.md, marginTop: SPACING.xs, gap: SPACING.sm },
  quickActionRow: { flexDirection: 'row', gap: SPACING.sm },
  quickActionBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
  },
  quickActionText: { ...TYPOGRAPHY.bodyBold, fontSize: 13.5 },
  createLeadCta: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: SPACING.lg,
  },
  createLeadCtaText: { ...TYPOGRAPHY.bodyBold, color: COLORS.white, fontSize: 14 },
});
