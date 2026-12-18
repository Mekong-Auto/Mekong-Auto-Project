import { describe, expect, it } from 'vitest';
import type { StaffJobTask } from '@mekong/api-client';
import {
  REQUEST_MODE_LABEL,
  allDiagnosisFinished,
  deriveLane,
  diagnosisNotes,
  diagnosisTasksOf,
  encodeDiagnosisBrief,
  encodeFlowMeta,
  flowStages,
  isDiagnosisTask,
  parseBookingMode,
  parseFindingLines,
  parseFlowMeta,
  primaryDiagnosisTask,
  promisedAtOf,
  quotationSendGuard,
  stageIndex,
  suggestRequestMode,
  tasksMissingHours,
  zeroLaborTasks,
  type FlowMeta,
} from '../reception-flow';

function task(overrides: Partial<StaffJobTask> = {}): StaffJobTask {
  return {
    id: 'task-1',
    jobCardId: 'job-1',
    taskName: 'Hạng mục',
    standardLaborHours: 1,
    hourlyRate: 200_000,
    status: 'PENDING',
    taskType: 'REPAIR',
    approvalStatus: 'NOT_REQUIRED',
    ...overrides,
  };
}

describe('marker [WORKSHOP-FLOW]', () => {
  it('giữ nguyên triệu chứng gốc và đọc lại đủ trường của nhánh kiểm tra', () => {
    const meta: FlowMeta = {
      requestMode: 'INSPECT_THEN_REPAIR',
      lane: 'INSPECT_FIRST',
      promisedAt: '2026-12-12T17:00',
      advisorNote: 'Khách chờ lấy buổi chiều\nkhông rửa xe',
      keyReceived: true,
      handedOffAt: '2026-12-11T09:30:00+07:00',
      resolution: 'REPAIR',
      resolutionAt: '2026-12-11T15:10:00+07:00',
      inspectionPackage: 'topic',
      inspectionSystems: ['ENGINE', 'BRAKE'],
      inspectionFee: 300_000.4,
      foremanAccepted: true,
      foremanAcceptedAt: '2026-12-11T14:00:00+07:00',
      prediagSymptoms: 'Kêu gầm trước khi qua đường xấu',
      prediagFindings: 'Nghi cao su cân bằng / rô-tuyn',
      prediagChecks: ['Kiểm tra gầm', 'Đọc lỗi OBD'],
      prediagAt: '2026-12-11T08:45:00+07:00',
      workAuth: [
        {
          id: 'auth-1',
          reason: 'Tháo dàn nóng | kiểm tra rò rỉ',
          amount: 500_000.6,
          status: 'APPROVED',
          requestedAt: '2026-12-11T10:00:00+07:00',
          decidedAt: '2026-12-11T10:05:00+07:00',
          note: 'Khách đồng ý tại quầy',
        },
        {
          id: 'auth-2',
          reason: 'Thay bơm nước',
          amount: 900_000,
          status: 'PENDING',
          requestedAt: '2026-12-11T10:10:00+07:00',
        },
      ],
    };

    const encoded = encodeFlowMeta('Khách báo kêu gầm khi qua đường xấu', meta);
    const { meta: parsed, body } = parseFlowMeta(encoded);

    expect(body).toBe('Khách báo kêu gầm khi qua đường xấu');
    expect(parsed.requestMode).toBe('INSPECT_THEN_REPAIR');
    expect(parsed.lane).toBe('INSPECT_FIRST');
    expect(parsed.promisedAt).toBe('2026-12-12T17:00');
    expect(parsed.advisorNote).toBe('Khách chờ lấy buổi chiều / không rửa xe');
    expect(parsed.keyReceived).toBe(true);
    expect(parsed.resolution).toBe('REPAIR');
    expect(parsed.inspectionPackage).toBe('TOPIC');
    expect(parsed.inspectionSystems).toEqual(['ENGINE', 'BRAKE']);
    expect(parsed.inspectionFee).toBe(300_000);
    expect(parsed.foremanAccepted).toBe(true);
    expect(parsed.prediagSymptoms).toBe('Kêu gầm trước khi qua đường xấu');
    expect(parsed.prediagFindings).toBe('Nghi cao su cân bằng / rô-tuyn');
    expect(parsed.prediagChecks).toEqual(['Kiểm tra gầm', 'Đọc lỗi OBD']);
    expect(parsed.prediagAt).toBe('2026-12-11T08:45:00+07:00');
    expect(parsed.workAuth).toHaveLength(2);
    expect(parsed.workAuth?.[0]).toMatchObject({
      id: 'auth-1',
      reason: 'Tháo dàn nóng / kiểm tra rò rỉ',
      amount: 500_001,
      status: 'APPROVED',
    });
    expect(parsed.workAuth?.[1].decidedAt).toBeUndefined();
  });

  it('cập nhật marker không tạo khối trùng và giữ phần triệu chứng', () => {
    const first = encodeFlowMeta('Kêu phanh', { requestMode: 'INSPECT_ONLY' });
    // encodeFlowMeta thay cả khối: nơi gọi phải tự trộn meta cũ (xem patchFlowMeta).
    const second = encodeFlowMeta(first, {
      ...parseFlowMeta(first).meta,
      resolution: 'INSPECTION_ONLY',
      inspectionFee: 600_000,
    });

    expect(second.match(/\[WORKSHOP-FLOW\]/g)).toHaveLength(1);
    expect(second.match(/\[\/WORKSHOP-FLOW\]/g)).toHaveLength(1);

    const { meta, body } = parseFlowMeta(second);
    expect(body).toBe('Kêu phanh');
    expect(meta.requestMode).toBe('INSPECT_ONLY');
    expect(meta.resolution).toBe('INSPECTION_ONLY');
    expect(meta.inspectionFee).toBe(600_000);
  });

  it('không có marker thì trả nguyên văn, không suy diễn', () => {
    expect(parseFlowMeta('Xe rung khi phanh')).toEqual({ meta: {}, body: 'Xe rung khi phanh' });
    expect(parseFlowMeta(null)).toEqual({ meta: {}, body: '' });
  });

  it('ưu tiên giờ hẹn trả trong marker rồi mới tới dữ liệu Job Card', () => {
    expect(promisedAtOf({ promisedAt: '2026-12-12T10:00' }, {})).toBe('2026-12-12T10:00');
    expect(
      promisedAtOf({ promisedAt: '2026-12-12T10:00' }, { promisedAt: '2026-12-12T08:00' }),
    ).toBe('2026-12-12T10:00');
    expect(promisedAtOf({ promisedAt: null }, { promisedAt: '2026-12-12T09:00' })).toBe('2026-12-12T09:00');
    expect(promisedAtOf({ promisedAt: null }, {})).toBeNull();
  });
});

describe('suy ra làn xử lý', () => {
  it('đọc tiền tố đặt lịch, không phân biệt hoa thường', () => {
    expect(parseBookingMode('[chỉ kiểm tra] xe kêu')).toBe('INSPECT_ONLY');
    expect(parseBookingMode('[SỬA CHỮA THEO YÊU CẦU] thay dầu')).toBe('REPAIR_ON_REQUEST');
    expect(parseBookingMode('không tiền tố')).toBeNull();
  });

  it('gợi ý hình thức theo loại dịch vụ và hạng mục khách yêu cầu', () => {
    expect(suggestRequestMode('GENERAL_REPAIR', '[CHỈ KIỂM TRA]')).toBe('INSPECT_ONLY');
    expect(suggestRequestMode('RECALL')).toBe('REPAIR_ON_REQUEST');
    expect(suggestRequestMode('GENERAL_REPAIR', null, false)).toBe('INSPECT_THEN_REPAIR');
    // Sửa chữa chung luôn kiểm tra/chẩn đoán trước, kể cả khi đã có hạng mục khách nêu.
    expect(suggestRequestMode('GENERAL_REPAIR', null, true)).toBe('INSPECT_THEN_REPAIR');
  });

  it('chọn làn đúng: bảo hành xác minh trước, kiểm tra trước, còn lại làn nhanh', () => {
    expect(deriveLane('RECALL', 'REPAIR_ON_REQUEST')).toBe('VERIFY_FIRST');
    expect(deriveLane('GENERAL_REPAIR', 'INSPECT_ONLY')).toBe('INSPECT_FIRST');
    expect(deriveLane('GENERAL_REPAIR', 'INSPECT_THEN_REPAIR')).toBe('INSPECT_FIRST');
    expect(deriveLane('GENERAL_REPAIR', 'REPAIR_ON_REQUEST')).toBe('INSPECT_FIRST');
    expect(deriveLane('PERIODIC_MAINTENANCE', 'REPAIR_ON_REQUEST')).toBe('FAST_LANE');
  });

  it('làn nhanh không có bước kiểm tra, làn kiểm tra thì có', () => {
    expect(flowStages('FAST_LANE').map((stage) => stage.id)).not.toContain('INSPECTING');
    expect(flowStages('INSPECT_FIRST').map((stage) => stage.id)).toContain('INSPECTING');
  });

  it('đánh dấu bước hiện tại gồm nhánh hoàn tất kiểm tra', () => {
    const lane = 'INSPECT_FIRST' as const;
    const stages = flowStages(lane);
    expect(stageIndex({ status: 'INTAKE', lane, diagnosisState: 'NONE' })).toBe(
      stages.findIndex((stage) => stage.id === 'INSPECTING'),
    );
    expect(stageIndex({ status: 'INTAKE', lane, diagnosisState: 'DONE' })).toBe(
      stages.findIndex((stage) => stage.id === 'QUOTED'),
    );
    expect(stageIndex({ status: 'INSPECTION_COMPLETED', lane, diagnosisState: 'DONE' })).toBe(
      stages.length - 1,
    );
    expect(stageIndex({ status: 'KHONG_CO', lane, diagnosisState: 'NONE' })).toBe(-1);
  });

  it('FE-WS-05: QC_PENDING ở bước QC, QC_PASSED chuyển sang Quyết toán, PAYMENT_PENDING sang Bàn giao', () => {
    const lane = 'FAST_LANE' as const;
    const stages = flowStages(lane);
    const qcAt = stages.findIndex((stage) => stage.id === 'QC');
    const paymentAt = stages.findIndex((stage) => stage.id === 'PAYMENT_PENDING');
    const handoverAt = stages.findIndex((stage) => stage.id === 'HANDOVER');
    expect(paymentAt).toBe(qcAt + 1);
    expect(handoverAt).toBe(paymentAt + 1);
    expect(stageIndex({ status: 'QC_PENDING', lane, diagnosisState: 'NONE' })).toBe(qcAt);
    expect(stageIndex({ status: 'QC_PASSED', lane, diagnosisState: 'NONE' })).toBe(paymentAt);
    expect(stageIndex({ status: 'PAYMENT_PENDING', lane, diagnosisState: 'NONE' })).toBe(handoverAt);
    expect(stageIndex({ status: 'COMPLETED', lane, diagnosisState: 'NONE' })).toBe(stages.length);
    expect(stageIndex({ status: 'CLOSED', lane, diagnosisState: 'NONE' })).toBe(stages.length);
  });

  it('FE-WS-05: luồng chính sách không thu tiền không chèn bước Quyết toán', () => {
    const lane = 'VERIFY_FIRST' as const;
    const stages = flowStages(lane, { customerPayExtras: false });
    expect(stages.map((stage) => stage.id)).not.toContain('PAYMENT_PENDING');
    const qcAt = stages.findIndex((stage) => stage.id === 'QC');
    expect(stageIndex({ status: 'QC_PENDING', lane, verifyStarted: true, customerPayExtras: false, diagnosisState: 'NONE' })).toBe(qcAt);
    expect(stageIndex({ status: 'QC_PASSED', lane, verifyStarted: true, customerPayExtras: false, diagnosisState: 'NONE' })).toBe(
      stages.findIndex((stage) => stage.id === 'HANDOVER'),
    );
    expect(stageIndex({ status: 'PAYMENT_PENDING', lane, verifyStarted: true, customerPayExtras: false, diagnosisState: 'NONE' })).toBe(
      stages.findIndex((stage) => stage.id === 'HANDOVER'),
    );
    expect(stageIndex({ status: 'COMPLETED', lane, verifyStarted: true, customerPayExtras: false, diagnosisState: 'NONE' })).toBe(
      stages.length,
    );
  });

  it('FE-WS-05: luồng chính sách có phát sinh khách trả vẫn có bước Quyết toán', () => {
    const lane = 'VERIFY_FIRST' as const;
    const stages = flowStages(lane, { customerPayExtras: true });
    const qcAt = stages.findIndex((stage) => stage.id === 'QC');
    expect(stages[qcAt + 1]?.id).toBe('PAYMENT_PENDING');
    expect(stageIndex({ status: 'QC_PASSED', lane, verifyStarted: true, customerPayExtras: true, diagnosisState: 'NONE' })).toBe(qcAt + 1);
    expect(stageIndex({ status: 'PAYMENT_PENDING', lane, verifyStarted: true, customerPayExtras: true, diagnosisState: 'NONE' })).toBe(
      stages.findIndex((stage) => stage.id === 'HANDOVER'),
    );
  });
});

describe('hạng mục chẩn đoán', () => {
  it('nhận diện loại DIAGNOSIS và bỏ hạng mục đã huỷ', () => {
    const tasks = [
      task({ id: 'd1', taskType: 'DIAGNOSIS', notes: 'Nhóm động cơ' }),
      task({ id: 'd2', taskType: 'diagnosis', status: 'CANCELLED', notes: 'Nhóm phanh' }),
      task({ id: 'r1', taskType: 'REPAIR' }),
    ];
    expect(isDiagnosisTask(tasks[0])).toBe(true);
    expect(isDiagnosisTask({ taskType: null })).toBe(false);
    expect(diagnosisTasksOf(tasks).map((item) => item.id)).toEqual(['d1']);
    expect(diagnosisNotes(tasks)).toBe('Nhóm động cơ');
  });

  it('ưu tiên hạng mục còn mở và xác định khi tất cả đã xong', () => {
    const open = task({ id: 'd1', taskType: 'DIAGNOSIS', status: 'DISPATCHED' });
    const finished = task({ id: 'd2', taskType: 'DIAGNOSIS', status: 'FINISHED' });
    expect(primaryDiagnosisTask([finished, open])?.id).toBe('d1');
    expect(primaryDiagnosisTask([finished])?.id).toBe('d2');
    expect(primaryDiagnosisTask([])).toBeNull();
    expect(allDiagnosisFinished([open])).toBe(false);
    expect(allDiagnosisFinished([finished])).toBe(true);
    expect(allDiagnosisFinished([])).toBe(false);
  });

  it('đọc mỗi dòng phát hiện thành tên/giờ/đơn giá, bỏ dòng không hợp lệ', () => {
    const findings = parseFindingLines('Má phanh trước | 1,5 | 250.000đ\nA\nĐĩa phanh xước nhẹ');
    expect(findings).toHaveLength(2);
    expect(findings[0]).toMatchObject({ name: 'Má phanh trước', hours: 1.5, rate: 250_000 });
    expect(findings[1]).toMatchObject({ name: 'Đĩa phanh xước nhẹ', hours: undefined, rate: undefined });
  });

  it('soạn hướng dẫn KTV theo hình thức + triệu chứng + chỉ định', () => {
    const brief = encodeDiagnosisBrief({
      requestMode: 'INSPECT_THEN_REPAIR',
      symptoms: 'Rung khi phanh\ngiật khi tăng tốc',
      checks: ['Đọc lỗi OBD', 'Chạy thử'],
      note: 'Khách chờ',
    });
    expect(brief).toContain(`Hình thức: ${REQUEST_MODE_LABEL.INSPECT_THEN_REPAIR}`);
    expect(brief).toContain('Triệu chứng khách khai: Rung khi phanh / giật khi tăng tốc');
    expect(brief).toContain('Chỉ định kiểm tra: Đọc lỗi OBD, Chạy thử');
    expect(brief).toContain('Dặn dò riêng: Khách chờ');
  });
});

describe('cổng gửi báo giá', () => {
  it('chưa có hạng mục hợp lệ thì chặn', () => {
    const guard = quotationSendGuard([]);
    expect(guard.blockers[0]).toContain('Chưa có hạng mục khách phải trả');
  });

  it('hạng mục thiếu giờ công bị chặn, hạng mục đã huỷ/từ chối bị bỏ qua', () => {
    const guard = quotationSendGuard([
      task({ id: 'r1', taskName: 'Thay má phanh', standardLaborHours: 0 }),
      task({ id: 'r2', taskName: 'Đã huỷ', status: 'CANCELLED', standardLaborHours: 0 }),
      task({ id: 'r3', taskName: 'Khách từ chối', approvalStatus: 'REJECTED', standardLaborHours: 0 }),
    ]);
    expect(guard.blockers).toHaveLength(1);
    expect(guard.blockers[0]).toContain('Thay má phanh');
    expect(guard.blockers[0]).not.toContain('Đã huỷ');
    expect(guard.blockers[0]).not.toContain('Khách từ chối');
  });

  it('hạng mục DIAGNOSIS 0 giờ/0đ không bị coi là thiếu giờ hay giá 0', () => {
    const diagnosis = task({
      taskType: 'DIAGNOSIS',
      standardLaborHours: 0,
      hourlyRate: 0,
      status: 'DISPATCHED',
    });
    expect(tasksMissingHours([diagnosis])).toEqual([]);
    expect(zeroLaborTasks([diagnosis])).toEqual([]);
  });

  it('cảnh báo đơn giá 0đ và hạng mục còn chờ khách duyệt', () => {
    const guard = quotationSendGuard([
      task({ id: 'r1', taskName: 'Cân chỉnh thước lái', hourlyRate: 0 }),
      task({ id: 'r2', taskName: 'Thay lọc gió', approvalStatus: 'PENDING_APPROVAL' }),
    ]);
    expect(guard.blockers).toEqual([]);
    expect(guard.warnings.join(' ')).toContain('Cân chỉnh thước lái');
    expect(guard.warnings.join(' ')).toContain('chờ khách duyệt');
    expect(guard.pendingApprovalTasks.map((item) => item.id)).toEqual(['r2']);
  });
});
