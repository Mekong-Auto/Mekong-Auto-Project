const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

function load(path, resolve = () => ({}), globals = {}) {
  const filename = join(__dirname, '../src', path);
  const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  runInNewContext(outputText, { exports, require: resolve, ...globals }, { filename });
  return exports;
}

function modalHarness(platform) {
  const slots = [];
  const timers = [];
  const effects = [];
  let slot = 0;
  const hooks = {
    createContext: () => ({ Provider: 'Provider' }),
    useCallback: (callback) => callback,
    useEffect: (effect) => effects.push(effect),
    useRef: (current) => {
      const index = slot++;
      return slots[index] ?? (slots[index] = { current });
    },
    useState: (initial) => {
      const index = slot++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], (value) => { slots[index] = value; }];
    },
  };
  const jsx = (type, props) => ({ type, props });
  const { LuxuryModalProvider } = load('components/LuxuryModal.tsx', (name) => {
    if (name === 'react') return hooks;
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === 'react-native') return {
      Modal: 'Modal', TouchableOpacity: 'Button',
      Platform: { OS: platform },
      StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
      useWindowDimensions: () => ({ width: 400, fontScale: 1 }),
      Animated: {
        Value: class { setValue() {} },
        parallel: () => ({ start: (done) => done?.({ finished: true }) }),
        spring: () => ({}), timing: () => ({}),
      },
    };
    if (name === '../theme/tokens') return { COLORS: {}, FONTS: {}, RADIUS: {}, SHADOWS: {}, SPACING: {} };
    if (name === '../theme/RoleThemeContext') {
      return {
        useActiveRoleTheme: () => ({
          primary: '#8E661A',
          primaryDark: '#6B4B0F',
          soft: '#FBF5E8',
          border: '#E4CFA3',
          mist: '#FAF7F0',
          line: '#ECE3D0',
          ink: '#2B2110',
        }),
      };
    }
    return {};
  }, { setTimeout: (callback) => timers.push(callback) });

  function render() {
    slot = 0;
    const tree = LuxuryModalProvider({});
    for (const effect of effects.splice(0)) effect();
    return {
      modal: tree.props.children[1],
      show: tree.props.value.showModal,
    };
  }
  function firstButton(node) {
    if (node?.type === 'Button') return node;
    const children = node?.props?.children;
    if (children == null) return undefined;
    return [children].flat().map(firstButton).find(Boolean);
  }
  return { render, firstButton, flushTimers: () => timers.splice(0).forEach((timer) => timer()) };
}

test('iOS waits for the native receipt modal to dismiss before opening its next modal', () => {
  const { render, firstButton, flushTimers } = modalHarness('ios');
  let opens = 0;
  render().show({ type: 'success', title: 'Phiếu đã lưu', actions: [{ label: 'Xem ảnh', onPress: () => opens++ }] });
  const action = firstButton(render().modal).props.onPress;
  action();
  action();
  const closed = render().modal.props;
  assert.equal(closed.visible, false);
  flushTimers();
  assert.equal(opens, 0);
  closed.onDismiss();
  closed.onDismiss();
  assert.equal(opens, 1);
});

test('Android runs the receipt action after hiding the modal without an iOS event', () => {
  const { render, firstButton } = modalHarness('android');
  let opens = 0;
  render().show({ type: 'success', title: 'Phiếu đã lưu', actions: [{ label: 'Xem báo giá', onPress: () => opens++ }] });
  firstButton(render().modal).props.onPress();
  assert.equal(opens, 0);
  assert.equal(render().modal.props.visible, false);
  assert.equal(opens, 1);
});

test('KTV can jump directly to any valid page and rejects invalid page numbers', () => {
  const { parseWorkshopTaskPage } = load('utils/workshopDisplay.ts');
  assert.equal(parseWorkshopTaskPage('1', 251), 0);
  assert.equal(parseWorkshopTaskPage(' 120 ', 251), 119);
  assert.equal(parseWorkshopTaskPage('251', 251), 250);
  for (const input of ['', '0', '-1', '252', '1.5', '1e2', '9'.repeat(25)]) {
    assert.equal(parseWorkshopTaskPage(input, 251), undefined);
  }
});

test('Workshop display helpers describe new statuses, punctuality, recall remedies and KTV task lock rules', () => {
  const display = load('utils/workshopDisplay.ts');
  assert.equal(display.cardStatusLabel('CANCELLED'), 'Đã hủy phiếu');
  assert.equal(display.taskStatusLabel('CANCELLED'), 'Đã hủy');
  assert.equal(display.appointmentStatusLabel('PENDING_CONFIRMATION'), 'Chờ xác nhận');
  assert.equal(display.appointmentStatusLabel('ARRIVED'), 'Đã đến xưởng');
  assert.equal(display.receptionStatusLabel('RECEIVED'), 'Đã nhận bàn giao');
  assert.equal(display.receptionItemTypeLabel('DIAGNOSTIC'), 'Kiểm tra / Chẩn đoán');
  assert.equal(display.receptionItemTypeLabel('RECALL'), 'Triệu hồi hãng');
  assert.equal(display.serviceTypeLabel('PERIODIC_MAINTENANCE'), 'Bảo dưỡng định kỳ');
  assert.equal(display.serviceTypeLabel('INSPECTION_PACKAGE'), 'Gói kiểm tra kỹ thuật');
  assert.equal(display.serviceTypeLabel('WARRANTY_CLAIM'), 'Bảo hành chính hãng');
  assert.equal(display.serviceTypeLabel('RECALL_SERVICE'), 'Triệu hồi hãng');
  assert.equal(display.punctualityLabel('EARLY', 25, 0), 'Đến sớm 25 phút');
  assert.equal(display.punctualityLabel('LATE', 0, 18), 'Đến trễ 18 phút');
  assert.equal(display.punctualityLabel('LATE', 0, 135), 'Đến trễ 2 giờ 15 phút');
  assert.equal(display.punctualityLabel('LATE', 0, 8977), 'Đến trễ 6 ngày 5 giờ');
  assert.equal(display.punctualityLabel('ON_TIME', 0, 0), 'Đúng giờ');
  assert.match(display.recallRemedyLabel('INSPECT_AND_REPLACE'), /checklist/i);
  assert.match(display.getTechnicianTaskBlockReason({ status: 'DISPATCHED', job_card_status: 'QUOTED' }), /báo giá/i);
  assert.match(display.getTechnicianTaskBlockReason({ status: 'DISPATCHED', approval_status: 'PENDING_APPROVAL' }), /phê duyệt/i);
  assert.match(display.getTechnicianTaskBlockReason({ status: 'DISPATCHED', approval_status: 'REJECTED' }), /từ chối/i);
  assert.match(display.getTechnicianTaskBlockReason({ status: 'CANCELLED' }), /hủy/i);
  assert.match(display.getTechnicianTaskBlockReason({ status: 'DISPATCHED', approval_status: 'APPROVED', job_card_status: 'IN_PROGRESS', bay_id: null }), /khoang xưởng/i);
  assert.equal(display.getTechnicianTaskBlockReason({ status: 'FINISHED', bay_id: null }), null);
  assert.equal(display.getTechnicianTaskBlockReason({ status: 'DISPATCHED', approval_status: 'APPROVED', job_card_status: 'IN_PROGRESS', bay_id: 3 }), null);
  assert.equal(display.getTechnicianTaskBlockReason({ status: 'DISPATCHED', approval_status: 'APPROVED', job_card_status: 'IN_PROGRESS' }), null);
});

test('detectVehicleBodyType recognizes all 8 Toyota catalog body types including MPV and Altis', () => {
  const images = load('utils/vehicleImage.ts', () => 1);
  assert.equal(images.detectVehicleBodyType('Toyota Innova Cross 2.0 HEV'), 'MPV');
  assert.equal(images.detectVehicleBodyType('Toyota Veloz Cross Top'), 'MPV');
  assert.equal(images.detectVehicleBodyType('Toyota Corolla Altis 1.8V'), 'SEDAN');
  assert.equal(images.getBodyTypeLabelVi('MPV'), 'MPV đa dụng');
});

test('PaginationBar builds compact numbered page tokens with ellipsis for large page counts', () => {
  const { buildPaginationTokens } = load('components/PaginationBar.tsx', (name) => {
    if (name === 'react-native') return { StyleSheet: { create: (styles) => styles } };
    if (name === '../theme/tokens') return { AUTOMOTIVE: {}, COLORS: {}, FONTS: {}, MOTION: {}, RADIUS: {}, SHADOWS: {}, SPACING: {}, STAFF_CONTENT: {} };
    if (name === '../theme/RoleThemeContext') return { useRoleTheme: () => ({}) };
    return {};
  });
  assert.deepEqual([...buildPaginationTokens(1, 5)], [1, 2, 3, 4, 5]);
  assert.deepEqual([...buildPaginationTokens(1, 11)], [1, 2, 3, 4, 'ellipsis-right', 11]);
  assert.deepEqual([...buildPaginationTokens(4, 11)], [1, 2, 3, 4, 5, 'ellipsis-right', 11]);
  assert.deepEqual([...buildPaginationTokens(5, 99)], [1, 'ellipsis-left', 4, 5, 6, 'ellipsis-right', 99]);
  assert.deepEqual([...buildPaginationTokens(250, 251)], [1, 'ellipsis-left', 248, 249, 250, 251]);
  assert.deepEqual([...buildPaginationTokens(120, 251, true)], [1, 'ellipsis-left', 120, 'ellipsis-right', 251]);
});

test('currencyInput formats and parses Vietnamese VNĐ inputs cleanly', () => {
  const { formatVndInput, parseVndInput } = load('utils/currencyInput.ts');
  assert.equal(formatVndInput('700000000'), '700.000.000');
  assert.equal(formatVndInput('0015000000'), '15.000.000');
  assert.equal(formatVndInput('0'), '0');
  assert.equal(formatVndInput('abc'), '');
  assert.equal(parseVndInput('15.000.000'), 15000000);
  assert.equal(parseVndInput('700 000 000'), 700000000);
  assert.equal(parseVndInput(''), 0);
  assert.ok(Number.isNaN(parseVndInput('12a')));
});

test('advisorIntakeDraft persists, restores, expires after 24h, and detects meaningful draft changes', () => {
  const map = new Map();
  const draftMod = load(
    'services/advisorIntakeDraft.ts',
    (name) => {
      if (name === 'react-native') return { Platform: { OS: 'web' } };
      if (name === 'expo-file-system') return {};
      return {};
    },
    {
      localStorage: {
        get length() { return map.size; },
        key: (index) => [...map.keys()][index] ?? null,
        getItem: (key) => map.get(key) ?? null,
        setItem: (key, value) => map.set(key, value),
        removeItem: (key) => map.delete(key),
      },
    },
  );

  assert.equal(
    draftMod.hasMeaningfulDraftContent({ initialSymptoms: '   ', photos: [], intakeOdometer: '15000' }, 15000),
    false,
  );
  assert.equal(
    draftMod.hasMeaningfulDraftContent({ initialSymptoms: 'Rung phanh', photos: [], intakeOdometer: '15000' }, 15000),
    true,
  );
  assert.equal(
    draftMod.hasMeaningfulDraftContent({ initialSymptoms: '', photos: [], intakeOdometer: '15200' }, 15000),
    true,
  );

  const now = Date.parse('2026-12-19T15:00:00Z');
  draftMod.saveAdvisorIntakeDraft({
    vin: 'rl4bz3cdx00000001',
    intakeOdometer: '16500',
    selectedMilestone: 20000,
    fuelLevel: '3/4',
    selectedZones: ['Cản trước', 'Sườn trái'],
    initialSymptoms: 'Kiểm tra gầm khi qua gờ giảm tốc',
    customerId: '11111111-1111-4111-8111-111111111201',
    customerName: 'Nguyễn Minh Quân',
    customerPhone: '0909123456',
    photos: [{ uri: 'file:///photo1.jpg', zone: 'Cản trước' }],
    savedAt: new Date(now).toISOString(),
  });

  const restored = draftMod.readAdvisorIntakeDraft('RL4BZ3CDX00000001', now + 60_000);
  assert.ok(restored);
  assert.equal(restored.intakeOdometer, '16500');
  assert.equal(restored.photos.length, 1);
  assert.equal(restored.customerName, 'Nguyễn Minh Quân');

  // listAdvisorIntakeDrafts sorts newest-first and safely purges expired entries without skipping live drafts
  draftMod.saveAdvisorIntakeDraft({
    vin: 'RL4BZ3CDX00000002',
    intakeOdometer: '21000',
    selectedMilestone: 20000,
    fuelLevel: '1/2',
    selectedZones: ['Cản trước'],
    initialSymptoms: 'Kiểm tra phanh trước',
    customerId: '11111111-1111-4111-8111-111111111202',
    photos: [],
    savedAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
  });
  draftMod.saveAdvisorIntakeDraft({
    vin: 'RL4BZ3CDX00000003',
    intakeOdometer: '31000',
    selectedMilestone: 30000,
    fuelLevel: '1/4',
    selectedZones: ['Cản sau'],
    initialSymptoms: 'Thay dầu định kỳ',
    customerId: '11111111-1111-4111-8111-111111111203',
    photos: [],
    savedAt: new Date(now + 5 * 60 * 60 * 1000).toISOString(),
  });

  // At now + 25h: VIN 001 is expired (>24h), while 002 and 003 remain valid & sorted newest-first
  const listed = draftMod.listAdvisorIntakeDrafts(now + 25 * 60 * 60 * 1000);
  assert.deepEqual(
    Array.from(listed, (item) => item.vin),
    ['RL4BZ3CDX00000003', 'RL4BZ3CDX00000002'],
  );
  assert.equal(draftMod.countAdvisorIntakeDrafts(now + 25 * 60 * 60 * 1000), 2);
  assert.equal(draftMod.readAdvisorIntakeDraft('RL4BZ3CDX00000001', now + 25 * 60 * 60 * 1000), null);
  assert.equal(draftMod.clearAllAdvisorIntakeDrafts(), 2);
  assert.equal(map.size, 0);
});

test('socketService computeReconnectDelayMs backs off exponentially up to 30s', () => {
  const { computeReconnectDelayMs } = load('services/socketService.ts', () => ({}), { process: { env: {} } });
  assert.deepEqual(
    [0, 1, 2, 3, 4, 8].map((attempt) => computeReconnectDelayMs(attempt)),
    [2000, 4000, 8000, 15000, 30000, 30000],
  );
});

test('workshopDisplay formats 360° lifecycle event labels, statuses and JOB_CARD highlights in Vietnamese', () => {
  const display = load('utils/workshopDisplay.ts');
  assert.equal(display.lifecycleEventTypeLabel('SALES_DELIVERY_SYNC'), 'Bàn giao xe mới');
  assert.equal(display.lifecycleEventTypeLabel('PRE_DELIVERY_ACCESSORY'), 'Phụ kiện trước giao');
  assert.equal(display.lifecycleEventTypeLabel('WARRANTY_RETURNED_PART'), 'Phụ tùng thu hồi');
  assert.equal(display.lifecycleEventShortLabel('RECALL_CAMPAIGN'), 'Triệu hồi');
  assert.equal(display.lifecycleEventStatusLabel('JOB_CARD', 'COMPLETED'), 'Đã hoàn thành');
  assert.equal(display.lifecycleEventStatusLabel('APPOINTMENT', 'ARRIVED'), 'Đã đến xưởng');
  assert.equal(display.lifecycleEventStatusLabel('PRE_DELIVERY_ACCESSORY', 'SHORTAGE_DELAYED'), 'Thiếu hàng · dời lịch');
  assert.equal(
    display.lifecycleEventDisplayTitle({
      eventType: 'APPOINTMENT',
      title: 'Lịch hẹn dịch vụ (PERIODIC_MAINTENANCE)',
      referenceCode: 'APT-01',
    }),
    'Lịch hẹn · Bảo dưỡng định kỳ',
  );
  const jobHighlights = display.lifecycleEventHighlights({
    eventType: 'JOB_CARD',
    summary: 'Loại: PERIODIC_MAINTENANCE · Thanh toán: CUSTOMER · Trạng thái: COMPLETED',
    metadata: { serviceType: 'PERIODIC_MAINTENANCE', billingMode: 'CUSTOMER', intakeOdometer: 15000, approvedQuotationTotal: 1529000 },
    details: { bayName: 'Khoang BAY-03', qcResult: 'PASSED', technicianNames: ['KTV Nguyễn Minh Quân'] },
  });
  assert.equal(jobHighlights.summary, 'Bảo dưỡng định kỳ · Khách thanh toán');
  assert.ok(jobHighlights.chips.some((chip) => chip.includes('15') && chip.includes('km')));
  assert.ok(jobHighlights.chips.includes('Khoang BAY-03'));
  assert.ok(jobHighlights.chips.includes('QC đạt'));
  assert.ok(jobHighlights.chips.includes('KTV: KTV Nguyễn Minh Quân'));
});

test('staffQuickActions computes installment estimates, schedule timeline buckets, and staff badge initials', () => {
  const quick = load('utils/staffQuickActions.ts', (name) => {
    if (name === 'react-native') {
      return {
        Linking: { canOpenURL: async () => true, openURL: async () => {} },
        Platform: { OS: 'ios' },
        Share: { share: async () => ({}) },
      };
    }
    return {};
  });

  // #8 Installment estimate math
  const est = quick.calculateInstallmentEstimate(1_000_000_000, 30, 5, 0.085);
  assert.equal(est.downPayment, 300_000_000);
  assert.equal(est.loanAmount, 700_000_000);
  assert.ok(est.monthlyPayment > 14_000_000 && est.monthlyPayment < 15_000_000);
  assert.ok(est.totalInterest > 0);

  // #13 Schedule timeline buckets (Asia/Ho_Chi_Minh)
  const now = Date.parse('2026-12-27T09:00:00+07:00');
  const todayTs = quick.parseScheduleTimestamp('2026-12-27T14:30:00+07:00');
  const tomorrowTs = quick.parseScheduleTimestamp('2026-12-28T10:00:00+07:00');
  const pastTs = quick.parseScheduleTimestamp('2026-12-25T08:15:00+07:00');
  assert.equal(quick.classifyScheduleBucket(todayTs, now).bucket, 'TODAY');
  assert.equal(quick.classifyScheduleBucket(todayTs, now).isNextCandidate, true);
  assert.equal(quick.classifyScheduleBucket(tomorrowTs, now).bucket, 'UPCOMING');
  assert.equal(quick.classifyScheduleBucket(pastTs, now).bucket, 'PAST');

  // #14 Digital Staff Badge initials
  assert.equal(quick.staffInitials('service.advisor'), 'SA');
  assert.equal(quick.staffInitials('Nguyễn Văn Minh'), 'NM');
  assert.equal(quick.staffInitials('tech'), 'TE');
});

test('Day, Dusk, and Night (Idea 1) design tokens meet >= 4.5:1 WCAG contrast across all 3 roles', () => {
  const { ROLE_THEMES_BY_MODE } = load('theme/tokens.ts', (name) => {
    if (name === 'react-native') return { Platform: { select: (obj) => obj.default ?? obj.ios } };
    return {};
  });

  function relativeLuminance(hex) {
    const clean = hex.replace('#', '');
    const rgb = [0, 2, 4].map((i) => {
      const c = parseInt(clean.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }
  function contrastRatio(fg, bg) {
    const l1 = relativeLuminance(fg);
    const l2 = relativeLuminance(bg);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  // Exact Idea 1 Advisor Night tokens approved by user
  const advNight = ROLE_THEMES_BY_MODE.night.SERVICE_ADVISOR;
  assert.equal(advNight.canvas, '#0E1315');
  assert.equal(advNight.surface, '#1A2225');
  assert.equal(advNight.border, '#2E3B40');
  assert.equal(advNight.badgeBg, '#0F4C55');
  assert.equal(advNight.ink, '#E8EEF0');
  assert.equal(advNight.muted, '#9DACB2');
  assert.equal(advNight.interactiveAccent, '#5CD3E3');
  assert.equal(advNight.success, '#4FD69C');
  assert.equal(advNight.error, '#FF9C8C');
  assert.equal(advNight.errorSoft, '#3A201E');

  // Package 3A & 3B: Day warning Burnt Terracotta (#C2410C) separated from Technician Brass (#8E661A)
  // and crisp sunlight-legible Day cards (>= 98% opaque) across all 3 roles
  const techDay = ROLE_THEMES_BY_MODE.day.TECHNICIAN;
  assert.equal(techDay.warning, '#C2410C');
  assert.equal(techDay.warningSoft, '#FFF3EB');
  assert.equal(techDay.warningBg, '#F7C6A3');
  assert.notEqual(techDay.warning, techDay.primary);
  assert.notEqual(techDay.warningSoft, techDay.soft);
  for (const role of ['SERVICE_ADVISOR', 'TECHNICIAN', 'CAR_SALES_STAFF']) {
    assert.equal(ROLE_THEMES_BY_MODE.day[role].cardGlass, 'rgba(255, 255, 255, 0.98)');
  }

  for (const mode of ['day', 'dusk', 'night']) {
    for (const role of ['SERVICE_ADVISOR', 'TECHNICIAN', 'CAR_SALES_STAFF']) {
      const t = ROLE_THEMES_BY_MODE[mode][role];
      const checks = [
        ['ink on canvas', t.ink, t.canvas],
        ['ink on surface', t.ink, t.surface],
        ['ink3 on canvas', t.ink3, t.canvas],
        ['ink3 on surface', t.ink3, t.surface],
        ['muted on canvas', t.muted, t.canvas],
        ['muted on surface', t.muted, t.surface],
        ['badgeInk on badgeBg', t.badgeInk, t.badgeBg],
        ['onPrimary on primary', t.onPrimary, t.primary],
        ['interactiveAccent on surface', t.interactiveAccent, t.surface],
        ['interactiveAccent on soft', t.interactiveAccent, t.soft],
        ['success on surface', t.success, t.surface],
        ['success on successSoft', t.success, t.successSoft],
        ['error on surface', t.error, t.surface],
        ['error on errorSoft', t.error, t.errorSoft],
        ['warning on surface', t.warning, t.surface],
        ['warning on warningSoft', t.warning, t.warningSoft],
      ];
      for (const [label, fg, bg] of checks) {
        const ratio = contrastRatio(fg, bg);
        assert.ok(
          ratio >= 4.5,
          `${mode}/${role} ${label} (${fg} on ${bg}) contrast ${ratio.toFixed(2)}:1 < 4.5:1`,
        );
      }
    }
  }
});

test('staffPreferences persists Day/Dusk/Night, haptic/sound, text scale, and device mode cleanly', () => {
  const store = new Map();
  const prefsMod = load(
    'services/staffPreferences.ts',
    (name) => {
      if (name === 'react-native') return { Platform: { OS: 'web' } };
      if (name === 'expo-file-system') return {};
      return {};
    },
    {
      localStorage: {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => store.set(k, v),
        removeItem: (k) => store.delete(k),
      },
    },
  );

  let transitions = 0;
  let lastMode = '';
  const unsub = prefsMod.subscribeThemeTransition((_seq, mode) => {
    transitions += 1;
    lastMode = mode;
  });

  assert.equal(prefsMod.getStaffPreferencesSnapshot().themeMode, 'day');
  prefsMod.setThemeModePreference('dusk');
  assert.equal(transitions, 1);
  assert.equal(lastMode, 'dusk');
  prefsMod.setThemeModePreference('night');
  assert.equal(transitions, 2);
  assert.equal(lastMode, 'night');

  prefsMod.updateStaffPreferences({
    hapticAndSoundEnabled: false,
    textScaleMode: 'large',
    deviceMode: 'personal',
  });

  // Per-role accent palette switching persists independently per role and triggers theme transition
  assert.equal(
    prefsMod.resolveEffectivePaletteKey('SERVICE_ADVISOR', prefsMod.getStaffPreferencesSnapshot()),
    'SERVICE_ADVISOR',
  );
  prefsMod.setRoleAccentPalettePreference('SERVICE_ADVISOR', 'CAR_SALES_STAFF');
  assert.equal(transitions, 3);
  assert.equal(
    prefsMod.resolveEffectivePaletteKey('SERVICE_ADVISOR', prefsMod.getStaffPreferencesSnapshot()),
    'CAR_SALES_STAFF',
  );
  assert.equal(
    prefsMod.resolveEffectivePaletteKey('TECHNICIAN', prefsMod.getStaffPreferencesSnapshot()),
    'TECHNICIAN',
  );

  // Reload from persisted storage preserves per-role accent choice
  prefsMod.resetStaffPreferencesCacheForTests();
  const reloadedPersonal = prefsMod.getStaffPreferencesSnapshot();
  assert.equal(reloadedPersonal.themeMode, 'night');
  assert.equal(reloadedPersonal.hapticAndSoundEnabled, false);
  assert.equal(reloadedPersonal.textScaleMode, 'large');
  assert.equal(reloadedPersonal.deviceMode, 'personal');
  assert.equal(reloadedPersonal.accentPaletteByRole.SERVICE_ADVISOR, 'CAR_SALES_STAFF');
  assert.equal(reloadedPersonal.accentPaletteByRole.TECHNICIAN, 'auto');
  assert.equal(prefsMod.textScaleMultiplierFor(reloadedPersonal.textScaleMode), 1.12);

  // Switching to shared device mode automatically resets all custom accent palettes back to role default
  prefsMod.updateStaffPreferences({ deviceMode: 'shared' });
  assert.equal(transitions, 4);
  const sharedSnap = prefsMod.getStaffPreferencesSnapshot();
  assert.equal(sharedSnap.deviceMode, 'shared');
  assert.equal(sharedSnap.accentPaletteByRole.SERVICE_ADVISOR, 'auto');
  assert.equal(prefsMod.resolveEffectivePaletteKey('SERVICE_ADVISOR', sharedSnap), 'SERVICE_ADVISOR');

  // Attempts to override palette while in shared mode are ignored
  prefsMod.setRoleAccentPalettePreference('SERVICE_ADVISOR', 'TECHNICIAN');
  assert.equal(
    prefsMod.resolveEffectivePaletteKey('SERVICE_ADVISOR', prefsMod.getStaffPreferencesSnapshot()),
    'SERVICE_ADVISOR',
  );
  unsub();

  // Reloading in shared mode keeps shared state and default palettes
  prefsMod.resetStaffPreferencesCacheForTests();
  const reloaded = prefsMod.getStaffPreferencesSnapshot();
  assert.equal(reloaded.deviceMode, 'shared');
  assert.equal(reloaded.accentPaletteByRole.SERVICE_ADVISOR, 'auto');
  assert.equal(prefsMod.accentPaletteNameVi('SERVICE_ADVISOR'), 'Ngọc Bích');
  assert.equal(prefsMod.accentPaletteNameVi('TECHNICIAN'), 'Đồng Thau');
  assert.equal(prefsMod.accentPaletteNameVi('CAR_SALES_STAFF'), 'Lam Thép');

  // Shared device sign-out resets ALL visual settings (themeMode, textScale, sound, palettes) for next shift
  prefsMod.handleStaffSignOutPreferences();
  const afterSharedSignOut = prefsMod.getStaffPreferencesSnapshot();
  assert.equal(afterSharedSignOut.deviceMode, 'shared');
  assert.equal(afterSharedSignOut.themeMode, 'day');
  assert.equal(afterSharedSignOut.textScaleMode, 'normal');
  assert.equal(afterSharedSignOut.hapticAndSoundEnabled, true);
  assert.equal(afterSharedSignOut.accentPaletteByRole.SERVICE_ADVISOR, 'auto');

  // Personal device isolates preferences per Identity userId (Option A)
  prefsMod.updateStaffPreferences({ deviceMode: 'personal' });
  prefsMod.setActivePreferenceAccount('11111111-1111-4111-8111-111111111111');
  prefsMod.setThemeModePreference('night');
  prefsMod.setRoleAccentPalettePreference('SERVICE_ADVISOR', 'TECHNICIAN');
  prefsMod.updateStaffPreferences({ textScaleMode: 'large', hapticAndSoundEnabled: false });

  // User A signs out -> User B signs in on same phone -> User B starts cleanly from defaults
  prefsMod.handleStaffSignOutPreferences();
  prefsMod.setActivePreferenceAccount('22222222-2222-4222-8222-222222222222');
  const userBSnap = prefsMod.getStaffPreferencesSnapshot();
  assert.equal(userBSnap.themeMode, 'day');
  assert.equal(userBSnap.textScaleMode, 'normal');
  assert.equal(userBSnap.hapticAndSoundEnabled, true);
  assert.equal(prefsMod.resolveEffectivePaletteKey('SERVICE_ADVISOR', userBSnap), 'SERVICE_ADVISOR');

  // User A signs back in after cold reload -> User A's saved look is restored intact
  prefsMod.resetStaffPreferencesCacheForTests();
  prefsMod.setActivePreferenceAccount('11111111-1111-4111-8111-111111111111');
  const userARestored = prefsMod.getStaffPreferencesSnapshot();
  assert.equal(userARestored.deviceMode, 'personal');
  assert.equal(userARestored.themeMode, 'night');
  assert.equal(userARestored.textScaleMode, 'large');
  assert.equal(userARestored.hapticAndSoundEnabled, false);
  assert.equal(prefsMod.resolveEffectivePaletteKey('SERVICE_ADVISOR', userARestored), 'TECHNICIAN');
});

test('moodSounds plays distinct native WAV chimes via expo-audio with downloadFirst, iOS prime, and respects mute toggle', async () => {
  let audioModeSet = null;
  const created = new Map();
  const hapticsLog = [];
  let soundEnabled = true;

  const soundsMod = load(
    'utils/moodSounds.ts',
    (name) => {
      if (name === 'react-native') return { Platform: { OS: 'ios' } };
      if (name.endsWith('.wav')) return name;
      if (name === '../services/staffPreferences') {
        return {
          getStaffPreferencesSnapshot: () => ({ hapticAndSoundEnabled: soundEnabled }),
        };
      }
      if (name === './haptics') {
        return {
          hapticLight: () => hapticsLog.push('light'),
          hapticSelection: () => hapticsLog.push('selection'),
          hapticMedium: () => hapticsLog.push('medium'),
        };
      }
      if (name === 'expo-audio') {
        return {
          setAudioModeAsync: async (mode) => {
            audioModeSet = mode;
          },
          setIsAudioActiveAsync: async () => {},
          createAudioPlayer: (source, options) => {
            const player = {
              source,
              options,
              volume: 1,
              muted: false,
              playing: false,
              currentTime: 0,
              audiblePlayCount: 0,
              silentPrimeCount: 0,
              seekArgs: [],
              pauseCount: 0,
              play() {
                this.playing = true;
                if (this.muted || this.volume === 0) {
                  this.silentPrimeCount += 1;
                } else {
                  this.audiblePlayCount += 1;
                }
              },
              pause() {
                this.playing = false;
                this.pauseCount += 1;
              },
              async seekTo(sec, tolBefore, tolAfter) {
                this.currentTime = sec;
                this.seekArgs.push([sec, tolBefore, tolAfter]);
              },
            };
            created.set(source, player);
            return player;
          },
        };
      }
      return {};
    },
    { setTimeout, clearTimeout },
  );

  soundsMod.preloadMoodSounds();
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(audioModeSet?.playsInSilentMode, true);
  assert.equal(audioModeSet?.interruptionMode, 'mixWithOthers');
  assert.equal(created.size, 3);

  const dayPlayer = created.get('../../assets/sounds/mood-day.wav');
  const duskPlayer = created.get('../../assets/sounds/mood-dusk.wav');
  const nightPlayer = created.get('../../assets/sounds/mood-night.wav');
  assert.equal(dayPlayer.options?.keepAudioSessionActive, true);
  assert.equal(dayPlayer.options?.downloadFirst, true);
  assert.equal(dayPlayer.silentPrimeCount, 1);
  assert.equal(duskPlayer.silentPrimeCount, 1);
  assert.equal(nightPlayer.silentPrimeCount, 1);
  assert.equal(dayPlayer.muted, false);
  assert.equal(dayPlayer.volume, 1);

  // First tap of day plays audibly immediately after preload prime + exact seekTo(0, 0, 0)
  soundsMod.playMoodFeedback('day');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(dayPlayer.audiblePlayCount, 1);
  assert.deepEqual(dayPlayer.seekArgs[dayPlayer.seekArgs.length - 1], [0, 0, 0]);

  // Switching to dusk pauses day and plays dusk chime audibly on tap #1
  const dayPausesBeforeDusk = dayPlayer.pauseCount;
  soundsMod.playMoodFeedback('dusk');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(dayPlayer.pauseCount, dayPausesBeforeDusk + 1);
  assert.equal(duskPlayer.audiblePlayCount, 1);

  // First tap of night plays audibly immediately
  soundsMod.playMoodFeedback('night');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(nightPlayer.audiblePlayCount, 1);

  // Replaying day plays again with exact (0, 0) seek tolerances
  soundsMod.playMoodFeedback('day');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(dayPlayer.audiblePlayCount, 2);

  // When muted, playMoodFeedback does not play audio or fire haptics
  soundEnabled = false;
  const beforeHaptics = hapticsLog.length;
  soundsMod.playMoodFeedback('night');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(nightPlayer.audiblePlayCount, 1);
  assert.equal(hapticsLog.length, beforeHaptics);
});

test('moodSounds activates session before play, waits for cold WAV load, primes iOS AVPlayer, recovers failed players, and refreshes after foreground', async () => {
  const events = [];
  let appStateListener = null;
  let createCalls = 0;
  let audioModeCalls = 0;
  let activeCalls = 0;
  const playersBySource = new Map();

  const soundsMod = load(
    'utils/moodSounds.ts',
    (name) => {
      if (name === 'react-native') {
        return {
          Platform: { OS: 'ios' },
          AppState: {
            currentState: 'active',
            addEventListener: (_evt, cb) => {
              appStateListener = cb;
              return { remove() {} };
            },
          },
        };
      }
      if (name.endsWith('.wav')) return name;
      if (name === '../services/staffPreferences') {
        return { getStaffPreferencesSnapshot: () => ({ hapticAndSoundEnabled: true }) };
      }
      if (name === './haptics') {
        return { hapticLight() {}, hapticSelection() {}, hapticMedium() {} };
      }
      if (name === 'expo-audio') {
        return {
          setAudioModeAsync: async () => {
            audioModeCalls += 1;
            events.push('setAudioMode');
          },
          setIsAudioActiveAsync: async (active) => {
            activeCalls += 1;
            events.push(`setActive:${active}`);
          },
          createAudioPlayer: (source) => {
            createCalls += 1;
            const listeners = new Set();
            const isFirstDay = source.includes('mood-day') && createCalls === 1;
            const player = {
              source,
              volume: 1,
              muted: false,
              playing: false,
              currentTime: 0,
              isLoaded: !isFirstDay,
              currentStatus: { error: null, mediaServicesDidReset: false },
              audiblePlayCount: 0,
              silentPrimeCount: 0,
              removed: false,
              addListener(_evt, cb) {
                listeners.add(cb);
                return { remove: () => listeners.delete(cb) };
              },
              emitStatus(status) {
                if (typeof status.isLoaded === 'boolean') this.isLoaded = status.isLoaded;
                if ('error' in status) this.currentStatus.error = status.error;
                listeners.forEach((cb) => cb(status));
              },
              play() {
                this.playing = true;
                if (this.muted || this.volume === 0) {
                  this.silentPrimeCount += 1;
                  events.push(`prime:${source}`);
                } else {
                  this.audiblePlayCount += 1;
                  events.push(`play:${source}`);
                }
              },
              pause() {
                this.playing = false;
              },
              remove() {
                this.removed = true;
              },
              async seekTo(sec) {
                this.currentTime = sec;
              },
            };
            playersBySource.set(source, player);
            return player;
          },
        };
      }
      return {};
    },
    { setTimeout, clearTimeout },
  );

  // 1. Cold tap while player.isLoaded is still false -> waits for playbackStatusUpdate, primes silently, then plays audibly
  soundsMod.playMoodFeedback('day');
  await new Promise((r) => setTimeout(r, 15));
  const firstDayPlayer = playersBySource.get('../../assets/sounds/mood-day.wav');
  assert.equal(firstDayPlayer.audiblePlayCount, 0);
  assert.deepEqual(events.slice(0, 2), ['setAudioMode', 'setActive:true']);

  firstDayPlayer.emitStatus({ isLoaded: true, error: null });
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(firstDayPlayer.silentPrimeCount, 1);
  assert.equal(firstDayPlayer.audiblePlayCount, 1);
  assert.equal(firstDayPlayer.muted, false);
  assert.equal(firstDayPlayer.volume, 1);

  // 2. If cached player becomes errored (e.g. decoder lost), next tap disposes, recreates, primes, and plays audibly
  firstDayPlayer.currentStatus.error = 'AVPlayerItem failed';
  soundsMod.playMoodFeedback('day');
  await new Promise((r) => setTimeout(r, 90));
  const recoveredDayPlayer = playersBySource.get('../../assets/sounds/mood-day.wav');
  assert.equal(firstDayPlayer.removed, true);
  assert.notEqual(recoveredDayPlayer, firstDayPlayer);
  assert.equal(recoveredDayPlayer.audiblePlayCount, 1);

  // 3. Returning from background marks audio session stale and re-activates before playing
  const prevAudioModeCalls = audioModeCalls;
  const prevActiveCalls = activeCalls;
  appStateListener?.('background');
  appStateListener?.('active');
  soundsMod.playMoodFeedback('dusk');
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(audioModeCalls, prevAudioModeCalls + 1);
  assert.equal(activeCalls, prevActiveCalls + 1);
  assert.equal(playersBySource.get('../../assets/sounds/mood-dusk.wav').audiblePlayCount, 1);
});

test('advisorRecentVins tracks real looked-up VINs newest-first, caps at 5, expires after 12h, and clears on sign-out', () => {
  const store = new Map();
  const makeLocalStorage = () => ({
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  });
  const loadRecent = () => load('services/advisorRecentVins.ts', () => ({}), { localStorage: makeLocalStorage() });

  const mod = loadRecent();
  const t0 = Date.parse('2026-12-28T08:00:00+07:00');
  assert.deepEqual([...mod.listRecentAdvisorVins(t0)], []);

  // Add 6 distinct VINs -> capped at 5 newest-first
  for (let i = 1; i <= 6; i++) {
    mod.recordRecentAdvisorVin(
      {
        vin: `rl4bz3cdx0000000${i}`,
        licensePlate: `51K-100.0${i}`,
        model: `Toyota Fortuner 2.4 AT Legender ${i}`,
      },
      t0 + i * 60_000,
    );
  }
  const afterSix = mod.listRecentAdvisorVins(t0 + 10 * 60_000);
  assert.equal(afterSix.length, 5);
  assert.deepEqual(
    Array.from(afterSix, (item) => item.vin),
    [
      'RL4BZ3CDX00000006',
      'RL4BZ3CDX00000005',
      'RL4BZ3CDX00000004',
      'RL4BZ3CDX00000003',
      'RL4BZ3CDX00000002',
    ],
  );

  // Re-looking up an existing VIN promotes it to the front without duplicating
  const promoted = mod.recordRecentAdvisorVin(
    { vin: 'RL4BZ3CDX00000003', licensePlate: '51K-100.03', model: 'Toyota Vios 1.5G' },
    t0 + 20 * 60_000,
  );
  assert.equal(promoted.length, 5);
  assert.equal(promoted[0].vin, 'RL4BZ3CDX00000003');
  assert.equal(promoted[0].model, 'Toyota Vios 1.5G');

  // Fresh module instance restores from web localStorage and expires items older than 12h
  const reloaded = loadRecent();
  const stillFresh = reloaded.listRecentAdvisorVins(t0 + 25 * 60_000);
  assert.equal(stillFresh.length, 5);
  assert.equal(stillFresh[0].vin, 'RL4BZ3CDX00000003');

  // At t0 + 12h + 10m: entries recorded at t0+2m..t0+6m are expired (>12h), only the promoted entry (t0+20m) remains
  const afterTtl = reloaded.listRecentAdvisorVins(t0 + 12 * 60 * 60 * 1000 + 10 * 60_000);
  assert.deepEqual(
    Array.from(afterTtl, (item) => item.vin),
    ['RL4BZ3CDX00000003'],
  );

  // Sign-out clears memory and storage completely
  reloaded.clearRecentAdvisorVins();
  assert.deepEqual([...reloaded.listRecentAdvisorVins(t0 + 12 * 60 * 60 * 1000 + 11 * 60_000)], []);
  assert.equal(store.size, 0);

  // Model display helper strips Toyota prefix and truncates safely
  assert.equal(reloaded.formatShortVehicleModel('Toyota Vios 1.5G'), 'Vios 1.5G');
  assert.equal(reloaded.formatShortVehicleModel('Toyota Corolla Cross 1.8HEV'), 'Corolla Cross 1…');
  assert.equal(reloaded.formatShortVehicleModel('   '), 'Xe dịch vụ');
});

test('StaffPrimitives enforces >= 44px touch targets across all button sizes and unified Operate radii', () => {
  const tokens = load('theme/tokens.ts', (name) => {
    if (name === 'react-native') return { Platform: { select: (m) => m.default ?? {} } };
    return {};
  });
  const primitives = load('components/ui/StaffPrimitives.tsx', (name) => {
    if (name === 'react') return {};
    if (name === 'react/jsx-runtime') return { jsx: () => null, jsxs: () => null, Fragment: 'Fragment' };
    if (name === 'react-native') return { StyleSheet: { create: (s) => s } };
    if (name === '@expo/vector-icons/Ionicons') return () => null;
    if (name === '../../theme/tokens') return tokens;
    if (name === '../../theme/RoleThemeContext') return { useRoleTheme: () => ({}), useThemedColors: () => ({}) };
    if (name === '../../utils/haptics') return { hapticSelection: () => {} };
    if (name === '../MotionPrimitives') return { MotionPressable: () => null };
    return {};
  });

  const m = primitives.STAFF_PRIMITIVE_METRICS;
  assert.ok(m.buttonHeight.lg >= tokens.MOTION.touchMinSize);
  assert.ok(m.buttonHeight.md >= tokens.MOTION.touchMinSize);
  assert.ok(m.buttonHeight.sm >= tokens.MOTION.touchMinSize);
  assert.equal(m.buttonRadius.lg, 12);
  assert.equal(m.buttonRadius.md, tokens.RADIUS.sm);
  assert.equal(m.buttonRadius.sm, tokens.RADIUS.sm);
  assert.equal(m.chipRadius, tokens.RADIUS.xs);
  assert.equal(m.noticeRadius, tokens.RADIUS.sm);
  assert.equal(m.dotSize, 6);
  assert.equal(typeof primitives.StaffButton, 'function');
  assert.equal(typeof primitives.FilterChip, 'function');
  assert.equal(typeof primitives.StatusDotLabel, 'function');
  assert.equal(typeof primitives.InlineNotice, 'function');
});

test('EmptyStateCard maps all 4 illustration kinds to crisp Ionicons without react-native-svg', () => {
  const source = readFileSync(join(__dirname, '../src/components/EmptyStateCard.tsx'), 'utf8');
  assert.equal(source.includes('react-native-svg'), false);
  assert.equal(source.includes('StaffButton'), true);

  const tokens = load('theme/tokens.ts', (name) => {
    if (name === 'react-native') return { Platform: { select: (m) => m.default ?? {} } };
    return {};
  });
  const emptyMod = load('components/EmptyStateCard.tsx', (name) => {
    if (name === 'react') return {};
    if (name === 'react/jsx-runtime') return { jsx: () => null, jsxs: () => null, Fragment: 'Fragment' };
    if (name === 'react-native') return { StyleSheet: { create: (s) => s }, Text: 'Text', View: 'View' };
    if (name === '@expo/vector-icons/Ionicons') return () => null;
    if (name === '../theme/tokens') return tokens;
    if (name === '../theme/RoleThemeContext') return { useRoleTheme: () => tokens.ROLE_THEMES.SERVICE_ADVISOR };
    if (name === './ui/StaffPrimitives') return { StaffButton: () => null };
    return {};
  });

  assert.deepEqual(
    { ...emptyMod.EMPTY_STATE_ICONS },
    {
      leads: 'people-outline',
      inventory: 'car-sport-outline',
      workshop: 'construct-outline',
      history: 'document-text-outline',
    },
  );
  assert.equal(typeof emptyMod.EmptyStateCard, 'function');
});

test('WelcomeVideoBackdrop caches HTTP video to local file:// once and recovers on forceRedownload', async () => {
  let downloadCalls = 0;
  let deletedCount = 0;
  const disk = new Map();

  class FakeFile {
    constructor(_dir, name) {
      this.name = name;
      this.uri = `file:///cache/${name}`;
    }
    get exists() {
      return disk.has(this.name);
    }
    get size() {
      return disk.get(this.name) ?? 0;
    }
    delete() {
      if (disk.delete(this.name)) deletedCount += 1;
    }
    static async downloadFileAsync(_url, target) {
      downloadCalls += 1;
      disk.set(target.name, 4_617_407);
      return target;
    }
  }

  const videoMod = load('components/WelcomeVideoBackdrop.tsx', (name) => {
    if (name === 'react') {
      class Component {}
      return { default: { Component }, Component };
    }
    if (name === 'react/jsx-runtime') return { jsx: () => null, jsxs: () => null, Fragment: 'Fragment' };
    if (name === 'react-native') return { AppState: { currentState: 'active' }, Image: {}, Platform: { OS: 'ios' }, StyleSheet: { create: (s) => s, absoluteFill: {} }, View: 'View' };
    if (name === 'expo-file-system') return { File: FakeFile, Paths: { cache: 'cache' } };
    if (name === 'expo-image') return { Image: 'Image' };
    if (name === 'expo-video') return { useVideoPlayer: () => ({}), VideoView: 'VideoView' };
    if (name === 'react-native-reanimated') return { default: { View: 'AnimatedView' }, Easing: { bezier: () => () => 0, inOut: () => () => 0, sin: () => 0 }, useAnimatedStyle: () => ({}), useSharedValue: () => ({ get: () => 0, set: () => {} }), withRepeat: (x) => x, withSequence: (x) => x, withTiming: (x) => x };
    if (name === 'react-native-svg') return { default: 'Svg', Defs: 'Defs', LinearGradient: 'LinearGradient', Rect: 'Rect', Stop: 'Stop' };
    return {};
  });

  const httpUrl = 'http://192.168.1.5:8081/assets/assets/videos/welcome-fortuner.mp4?platform=ios';
  const fileName = videoMod.buildWelcomeVideoCacheFilename(httpUrl);
  assert.match(fileName, /^welcome-ambient-[0-9a-f]+\.mp4$/);

  // First call downloads once to local file:// cache
  const firstUri = await videoMod.ensureLocalWelcomeVideoUri(httpUrl);
  assert.equal(firstUri, `file:///cache/${fileName}`);
  assert.equal(downloadCalls, 1);

  // Second call reuses cached file:// URI without re-downloading over Metro HTTP
  const secondUri = await videoMod.ensureLocalWelcomeVideoUri(httpUrl);
  assert.equal(secondUri, firstUri);
  assert.equal(downloadCalls, 1);

  // Already-local file:// URIs (standalone builds) pass through untouched
  const localPassthrough = await videoMod.ensureLocalWelcomeVideoUri('file:///bundle/welcome.mp4');
  assert.equal(localPassthrough, 'file:///bundle/welcome.mp4');
  assert.equal(downloadCalls, 1);

  // forceRedownload purges corrupt cache and downloads cleanly
  const redownloaded = await videoMod.ensureLocalWelcomeVideoUri(httpUrl, true);
  assert.equal(redownloaded, firstUri);
  assert.equal(deletedCount, 1);
  assert.equal(downloadCalls, 2);
});

test('Android stability guards: WelcomeVideoBackdrop omits videoChangeFrameRateStrategy and moodSounds avoids eager Android ExoPlayer bursts', async () => {
  const welcomeSrc = readFileSync(
    join(__dirname, '../src/components/WelcomeVideoBackdrop.tsx'),
    'utf8',
  );
  // expo-video@58.0.14 calls ExoPlayer.setVideoChangeFrameRateStrategy off main thread in Constructor -> fatal crash on Android
  assert.equal(welcomeSrc.includes('videoChangeFrameRateStrategy'), false);

  const authSrc = readFileSync(join(__dirname, '../src/app/index.tsx'), 'utf8');
  assert.match(authSrc, /setShowIntro\(false\);\s*setStep\('welcome'\);/);

  const created = [];
  const soundsMod = load(
    'utils/moodSounds.ts',
    (name) => {
      if (name === 'react-native') return { Platform: { OS: 'android' } };
      if (name.endsWith('.wav')) return name;
      if (name === '../services/staffPreferences') {
        return { getStaffPreferencesSnapshot: () => ({ hapticAndSoundEnabled: true }) };
      }
      if (name === './haptics') {
        return { hapticLight() {}, hapticSelection() {}, hapticMedium() {} };
      }
      if (name === 'expo-audio') {
        return {
          setAudioModeAsync: async () => {},
          setIsAudioActiveAsync: async () => {},
          createAudioPlayer: (source, options) => {
            const player = {
              source,
              options,
              volume: 1,
              muted: false,
              playing: false,
              isLoaded: true,
              play() {
                this.playing = true;
              },
              pause() {
                this.playing = false;
              },
              async seekTo() {},
            };
            created.push(player);
            return player;
          },
        };
      }
      return {};
    },
    { setTimeout, clearTimeout },
  );

  // On Android, preloadMoodSounds refreshes audio mode without eagerly constructing 3 ExoPlayers
  soundsMod.preloadMoodSounds();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(created.length, 0);

  // First mood tap lazily creates 1 player with downloadFirst: false for bundled raw assets
  soundsMod.playMoodFeedback('dusk');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(created.length, 1);
  assert.equal(created[0].options?.downloadFirst, false);
  assert.equal(created[0].playing, true);

  // stopAllMoodSounds cleanly pauses active chimes before sign-out/quick-lock
  soundsMod.stopAllMoodSounds();
  assert.equal(created[0].playing, false);
});

test('workshopDisplay translates warranty reasons, real DB billingMode values, reception item types, and 360 lifecycle statuses', () => {
  const display = load('utils/workshopDisplay.ts');
  assert.equal(display.warrantyReasonLabel('ELIGIBLE', true), null);
  assert.match(display.warrantyReasonLabel('ELIGIBLE') ?? '', /Đủ điều kiện/);
  assert.match(display.warrantyReasonLabel('WARRANTY_NOT_CONFIGURED') ?? '', /chưa được thiết lập/i);
  assert.match(display.warrantyReasonLabel('WARRANTY_EXPIRED') ?? '', /quá thời hạn/i);
  assert.match(display.warrantyReasonLabel('WARRANTY_KM_EXCEEDED') ?? '', /vượt giới hạn/i);
  assert.match(display.warrantyReasonLabel('CURRENT_MILEAGE_UNAVAILABLE') ?? '', /số km hiện tại/i);

  assert.equal(display.receptionItemTypeLabel('MAINTENANCE_PACKAGE'), 'Gói bảo dưỡng định kỳ');
  assert.equal(display.receptionItemTypeLabel('OPERATION'), 'Hạng mục tiêu chuẩn');
  assert.equal(display.receptionItemTypeLabel('PARTS'), 'Phụ tùng thay thế');
  assert.equal(display.receptionItemTypeLabel('OUT_OF_SCOPE'), 'Ngoài phạm vi tiêu chuẩn');

  assert.equal(display.lifecycleEventStatusLabel('WARRANTY_RETURNED_PART', 'RECEIVED_AT_WAREHOUSE'), 'Kho đã nhận phụ tùng');
  assert.equal(display.lifecycleEventStatusLabel('WARRANTY_RETURNED_PART', 'SHIPPED_TO_OEM'), 'Đã gửi về hãng');
  assert.equal(display.lifecycleEventStatusLabel('WARRANTY_RETURNED_PART', 'SCRAPPED'), 'Đã thanh lý / hủy bỏ');
  assert.equal(display.lifecycleEventStatusLabel('RECALL_CAMPAIGN', 'INVITED'), 'Đã mời triệu hồi');
  assert.equal(display.lifecycleEventStatusLabel('WARRANTY_CLAIM', 'PENDING_APPROVAL'), 'Chờ phê duyệt');
  assert.equal(display.lifecycleEventStatusLabel('WARRANTY_CLAIM', 'CLOSED'), 'Đã đóng hồ sơ');

  // Real DB billing_mode values (CUSTOMER_PAY, WARRANTY_ONLY, RECALL_ONLY, MIXED) appear in JOB_CARD lifecycle highlights
  for (const [mode, expected] of [
    ['CUSTOMER_PAY', 'Khách thanh toán'],
    ['WARRANTY_ONLY', 'Bảo hành hãng'],
    ['RECALL_ONLY', 'Triệu hồi miễn phí'],
    ['MIXED', 'Kết hợp (Khách & Chính sách)'],
  ]) {
    const out = display.lifecycleEventHighlights({
      eventType: 'JOB_CARD',
      summary: null,
      metadata: { serviceType: 'PERIODIC_MAINTENANCE', billingMode: mode },
      details: null,
    });
    assert.ok(out.summary?.includes(expected), `Expected "${expected}" in "${out.summary}"`);
  }
});

test('Gói 3: login username inference recognizes seeded sales.staff01/02 accounts and .env stays aligned with security-ci mock defaults', () => {
  const indexSrc = readFileSync(join(__dirname, '../src/app/index.tsx'), 'utf8');
  assert.match(indexSrc, /sales\.staff01/);
  assert.match(indexSrc, /sales\.staff02/);

  const envSrc = readFileSync(join(__dirname, '../.env'), 'utf8');
  assert.match(envSrc, /^EXPO_PUBLIC_USE_MOCK_API=true$/m);
  assert.match(envSrc, /^EXPO_PUBLIC_USE_MOCK_SOCKET=true$/m);
  assert.match(envSrc, /^EXPO_PUBLIC_WORKSHOP_FOREMAN_ID=11111111-1111-4111-8111-111111111107$/m);
  assert.match(envSrc, /^EXPO_PUBLIC_USE_IDENTITY_WORKSHOP=$/m);
});
