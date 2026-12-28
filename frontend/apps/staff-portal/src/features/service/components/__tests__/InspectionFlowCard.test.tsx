/**
 * @vitest-environment jsdom
 */
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { StaffJobTask } from '@mekong/api-client';
import { InspectionFlowCard } from '../InspectionFlowCard';
import type { FlowMeta } from '../../workflow/reception-flow';

const api = vi.hoisted(() => ({
  createStaffJobTask: vi.fn(),
  updateStaffJobCardTask: vi.fn(),
  getStaffInspectionReport: vi.fn(),
  updateStaffInspectionReportItem: vi.fn(),
  foremanAcceptStaffInspectionReport: vi.fn(),
}));

vi.mock('@mekong/api-client', () => ({
  createStaffJobTask: api.createStaffJobTask,
  updateStaffJobCardTask: api.updateStaffJobCardTask,
  getStaffInspectionReport: api.getStaffInspectionReport,
  updateStaffInspectionReportItem: api.updateStaffInspectionReportItem,
  foremanAcceptStaffInspectionReport: api.foremanAcceptStaffInspectionReport,
}));

const catalog = vi.hoisted(() => {
  const groups = [
    {
      code: 'BRAKE',
      name: 'Phanh',
      summary: 'Độ mòn, rò rỉ dầu phanh, hiệu quả phanh.',
      items: [
        'Độ dày má phanh, tình trạng đĩa phanh',
        'Dầu phanh & rò rỉ',
        'Phanh tay, trợ lực phanh',
        'Đèn báo/cảm biến phanh',
        'Thử phanh khi xe chạy',
      ],
    },
    {
      code: 'ENGINE',
      name: 'Động cơ & truyền động',
      summary: 'Tình trạng nổ máy, rò rỉ, tiếng kêu, hộp số.',
      items: ['Mức dầu máy & hiện tượng rò rỉ'],
    },
  ];
  const topic = {
    code: 'TOPIC',
    name: 'Chuyên đề',
    tier: 'TOPIC',
    price: 600_000,
    durationMinutes: 90,
    summary: 'Kiểm tra sâu các hệ thống khách chọn.',
    systemSelection: 'CHOOSE_MULTIPLE',
    includedGroups: ['ENGINE', 'BRAKE'],
    minSystems: 1,
    includedSystems: 2,
    extraSystemPrice: 50_000,
    deepScan: false,
    repairDiscount: { type: 'PERCENT', value: 50 },
    active: true,
  };
  return {
    packages: [topic],
    groups,
    packageByCode: new Map([['TOPIC', topic]]),
    groupByCode: new Map(groups.map((group) => [group.code, group])),
  };
});

vi.mock('../../workflow/useInspectionCatalog', () => ({
  useInspectionCatalog: () => ({ catalog, isPending: false, isError: false }),
}));

const spies = {
  onCompleteInspection: vi.fn(),
  onOpenQuotation: vi.fn(),
  onReload: vi.fn(),
  onNotify: vi.fn(),
  patches: [] as Partial<FlowMeta>[],
};

function diagnosisTask(id: string, groupCode: string, savedResult?: string): StaffJobTask {
  const notes = `[NHÓM:${groupCode}]\nGói: Chuyên đề · Nhóm: Phanh`;
  return {
    id,
    jobCardId: 'job-1',
    taskName: `Kiểm tra · ${groupCode}`,
    standardLaborHours: 0,
    hourlyRate: 0,
    status: 'DISPATCHED',
    taskType: 'DIAGNOSIS',
    approvalStatus: 'NOT_REQUIRED',
    notes: savedResult
      ? `${notes}\n\n[KẾT QUẢ KIỂM TRA]\n${savedResult}\n[/KẾT QUẢ KIỂM TRA]`
      : notes,
  };
}

interface HarnessProps {
  tasks: StaffJobTask[];
  initialMeta?: FlowMeta;
  systems?: string[];
  status?: string;
  viewerRoles?: string[];
}

function Harness({
  tasks,
  initialMeta = {},
  systems = ['BRAKE'],
  status = 'IN_PROGRESS',
  viewerRoles,
}: HarnessProps) {
  const [meta, setMeta] = useState<FlowMeta>(initialMeta);
  const patch = async (next: Partial<FlowMeta>) => {
    spies.patches.push(next);
    setMeta((current) => ({ ...current, ...next }));
  };
  return (
    <InspectionFlowCard
      jobCardId="job-1"
      status={status}
      packageCode="TOPIC"
      systems={systems}
      tasks={tasks}
      meta={meta}
      viewerRoles={viewerRoles}
      onReload={spies.onReload}
      onNotify={spies.onNotify}
      onPatchMeta={patch}
      onCompleteInspection={spies.onCompleteInspection}
      onOpenQuotation={spies.onOpenQuotation}
    />
  );
}

function renderCard(props: HarnessProps) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <Harness {...props} />
    </QueryClientProvider>,
  );
}

function chooseFirstBrakeRowStatus(label: 'Đạt' | 'Cần xử lý') {
  fireEvent.click(screen.getAllByRole('combobox')[0]);
  fireEvent.click(screen.getByRole('option', { name: label }));
}

function markFirstBrakeRowNeedsWork(note = 'Má trước còn 2mm', proposal = 'Má phanh trước | 1,5 | 250.000') {
  chooseFirstBrakeRowStatus('Cần xử lý');
  fireEvent.change(screen.getByPlaceholderText('Hiện trạng / số đo / lưu ý'), { target: { value: note } });
  fireEvent.change(screen.getByPlaceholderText('Đề xuất sửa: Tên hạng mục | giờ công | đơn giá'), {
    target: { value: proposal },
  });
}

function markFirstBrakeRowPass() {
  chooseFirstBrakeRowStatus('Đạt');
}

beforeEach(() => {
  api.createStaffJobTask.mockReset().mockResolvedValue({});
  api.updateStaffJobCardTask.mockReset().mockResolvedValue({});
  api.getStaffInspectionReport.mockReset().mockRejectedValue(new Error('legacy job card'));
  api.updateStaffInspectionReportItem.mockReset().mockResolvedValue({});
  api.foremanAcceptStaffInspectionReport.mockReset().mockResolvedValue({
    id: 'report-1',
    jobCardId: 'job-1',
    inspectionPackageCode: 'TOPIC',
    status: 'ACCEPTED',
    foremanAcceptedAt: '2026-12-16T09:30:00+07:00',
    items: [],
  });
  spies.onCompleteInspection.mockReset().mockResolvedValue(undefined);
  spies.onOpenQuotation.mockReset();
  spies.onReload.mockReset();
  spies.onNotify.mockReset();
  spies.patches = [];
});

afterEach(cleanup);

describe('thẻ kiểm tra theo gói trên Job Card', () => {
  it('chỉ hiện nhóm thuộc gói và chặn lưu khi chưa nhập kết quả', async () => {
    renderCard({ tasks: [diagnosisTask('t-brake', 'BRAKE'), diagnosisTask('t-engine', 'ENGINE')] });

    expect(screen.getByText(/Kiểm tra theo gói · Chuyên đề/)).toBeTruthy();
    expect(screen.getByText('Phanh', { selector: 'p' })).toBeTruthy();
    expect(screen.queryByText('Động cơ & truyền động', { selector: 'p' })).toBeNull();
    expect(screen.getByText('0/5 mục đã kiểm tra')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Lưu kết quả kiểm tra/i }));
    await waitFor(() =>
      expect(screen.getByText('Chưa nhập kết quả nào — đánh dấu ít nhất một hạng mục.')).toBeTruthy(),
    );
    expect(api.updateStaffJobCardTask).not.toHaveBeenCalled();
  });

  it('lưu kết quả vào đúng hạng mục DIAGNOSIS của nhóm, giữ đề xuất sửa có cấu trúc', async () => {
    renderCard({ tasks: [diagnosisTask('t-brake', 'BRAKE')] });

    markFirstBrakeRowNeedsWork();
    fireEvent.click(screen.getByRole('button', { name: /Lưu kết quả kiểm tra/i }));

    await waitFor(() => expect(api.updateStaffJobCardTask).toHaveBeenCalledTimes(1));
    const [jobCardId, taskId, payload] = api.updateStaffJobCardTask.mock.calls[0];
    expect(jobCardId).toBe('job-1');
    expect(taskId).toBe('t-brake');
    expect(payload.notes).toContain('[NHÓM:BRAKE]');
    expect(payload.notes).toContain('[KẾT QUẢ KIỂM TRA]');
    expect(payload.notes).toContain(
      'BRAKE|Độ dày má phanh, tình trạng đĩa phanh|NEEDS_WORK|Má trước còn 2mm|Má phanh trước; 1,5; 250.000',
    );
    await waitFor(() =>
      expect(spies.onNotify).toHaveBeenCalledWith('Đã lưu kết quả kiểm tra cho 1 nhóm hệ thống.'),
    );
  });

  it('tạo hạng mục sửa từ kết quả Cần xử lý sau nghiệm thu và không tạo trùng khi bấm lại', async () => {
    api.getStaffInspectionReport.mockResolvedValue({
      id: 'report-1',
      jobCardId: 'job-1',
      inspectionPackageCode: 'TOPIC',
      status: 'ACCEPTED',
      foremanAcceptedAt: '2026-12-16T09:30:00+07:00',
      items: [
        {
          id: 'ri-brake-1',
          systemGroupCode: 'BRAKE',
          itemCode: 'BRAKE-1',
          itemName: 'Độ dày má phanh, tình trạng đĩa phanh',
          status: 'NEEDS_WORK',
          findings: 'Má trước còn 2mm',
        },
      ],
    });
    renderCard({
      tasks: [
        diagnosisTask(
          't-brake',
          'BRAKE',
          'BRAKE|Độ dày má phanh, tình trạng đĩa phanh|NEEDS_WORK|Má trước còn 2mm|Má phanh trước; 1,5; 250.000',
        ),
      ],
      initialMeta: {
        foremanAccepted: true,
        repairChoices: [
          { groupCode: 'BRAKE', item: 'Độ dày má phanh, tình trạng đĩa phanh', status: 'APPROVED' },
        ],
      },
    });

    await waitFor(() => expect(api.getStaffInspectionReport).toHaveBeenCalledTimes(1));
    const createButton = await screen.findByRole('button', { name: /Tạo 1 hạng mục khách đã đồng ý/i });
    expect(createButton).toHaveProperty('disabled', false);
    fireEvent.click(createButton);

    await waitFor(() => expect(api.createStaffJobTask).toHaveBeenCalledTimes(1));
    const [jobCardId, payload] = api.createStaffJobTask.mock.calls[0];
    expect(jobCardId).toBe('job-1');
    expect(payload).toMatchObject({
      taskName: 'Má phanh trước',
      standardLaborHours: 1.5,
      hourlyRate: 250_000,
      taskType: 'REPAIR',
      approvalStatus: 'PENDING_APPROVAL',
      sourceType: 'DIAGNOSIS_FINDING',
      reportItemId: 'ri-brake-1',
      approvalOrigin: 'INSPECTION_FINDING',
    });
    expect(payload.notes).toContain('Khách đồng ý sửa sau khi kiểm tra');
    expect(payload.notes).toContain('Nhóm: Phanh');
    expect(payload.notes).toContain('Hiện trạng: Má trước còn 2mm');
    expect(payload.notes).toContain('Đề xuất: Má phanh trước; 1,5; 250.000');

    const doneButton = await screen.findByRole('button', { name: /Đã tạo hạng mục sửa/i });
    expect(doneButton).toHaveProperty('disabled', true);
    fireEvent.click(doneButton);
    expect(api.createStaffJobTask).toHaveBeenCalledTimes(1);
  });

  it('chưa lưu kết quả thì chưa thể nghiệm thu quản đốc', () => {
    renderCard({ tasks: [diagnosisTask('t-brake', 'BRAKE')] });
    markFirstBrakeRowPass();

    expect(screen.getByRole('button', { name: /Nghiệm thu kết quả/i })).toHaveProperty('disabled', true);
    expect(screen.getByText('Lưu kết quả kiểm tra trước khi quản đốc nghiệm thu.')).toBeTruthy();
  });

  it('chốt "Chỉ kiểm tra" thu đủ giá gói và gọi hoàn tất kiểm tra', async () => {
    renderCard({
      tasks: [diagnosisTask('t-brake', 'BRAKE', 'BRAKE|Độ dày má phanh, tình trạng đĩa phanh|PASS||')],
      initialMeta: { foremanAccepted: true },
    });

    fireEvent.click(screen.getByRole('button', { name: /Chốt chỉ kiểm tra/i }));

    await waitFor(() => expect(spies.onCompleteInspection).toHaveBeenCalledTimes(1));
    expect(spies.onOpenQuotation).not.toHaveBeenCalled();
    expect(spies.patches[0]).toMatchObject({
      resolution: 'INSPECTION_ONLY',
      inspectionPackage: 'TOPIC',
      inspectionSystems: ['BRAKE'],
      inspectionFee: 600_000,
    });
    expect(spies.patches[0].resolutionAt).toBeTruthy();
  });

  it('chốt "Đồng ý sửa" sau khi đã tạo hạng mục, áp giảm 50% của gói Chuyên đề và mở báo giá', async () => {
    renderCard({
      tasks: [
        diagnosisTask(
          't-brake',
          'BRAKE',
          'BRAKE|Độ dày má phanh, tình trạng đĩa phanh|NEEDS_WORK|Má trước còn 2mm|Má phanh trước; 1,5; 250.000',
        ),
      ],
      initialMeta: {
        foremanAccepted: true,
        repairTasksAt: '2026-12-11T10:00:00+07:00',
        repairChoices: [
          { groupCode: 'BRAKE', item: 'Độ dày má phanh, tình trạng đĩa phanh', status: 'APPROVED' },
        ],
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /Chốt đồng ý sửa/i }));

    await waitFor(() => expect(spies.onOpenQuotation).toHaveBeenCalledTimes(1));
    expect(spies.onCompleteInspection).not.toHaveBeenCalled();
    expect(spies.patches[0]).toMatchObject({ resolution: 'REPAIR', inspectionFee: 300_000 });
  });

  it('ghi nhận nghiệm thu quản đốc sau khi lưu kết quả', async () => {
    renderCard({
      tasks: [diagnosisTask('t-brake', 'BRAKE', 'BRAKE|Độ dày má phanh, tình trạng đĩa phanh|PASS||')],
    });

    fireEvent.click(screen.getByRole('button', { name: /Nghiệm thu kết quả/i }));
    await waitFor(() => expect(spies.patches[0]).toMatchObject({ foremanAccepted: true }));
    expect(spies.patches[0].foremanAcceptedAt).toBeTruthy();
  });

  it('lưu phí thu thực tế khác chính sách phải kèm lý do', async () => {
    renderCard({
      tasks: [diagnosisTask('t-brake', 'BRAKE', 'BRAKE|Độ dày má phanh, tình trạng đĩa phanh|PASS||')],
      initialMeta: { foremanAccepted: true },
    });

    fireEvent.change(screen.getByPlaceholderText('600000'), { target: { value: '450.000' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phí/i }));
    await waitFor(() =>
      expect(screen.getByText('Thu khác chính sách cần ghi lý do và người có thẩm quyền duyệt.')).toBeTruthy(),
    );
    expect(spies.patches).toHaveLength(0);

    fireEvent.change(screen.getByPlaceholderText('VD: quản lý duyệt miễn phí cho khách quen'), {
      target: { value: 'Quản lý duyệt giảm cho khách quen' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phí/i }));
    await waitFor(() =>
      expect(spies.patches[0]).toMatchObject({
        inspectionFee: 450_000,
        feeOverrideReason: 'Quản lý duyệt giảm cho khách quen',
      }),
    );
  });

  it('nghiệm thu quản đốc gọi patch đúng một lần và khoá kết quả', async () => {
    renderCard({
      tasks: [diagnosisTask('t-brake', 'BRAKE', 'BRAKE|Độ dày má phanh, tình trạng đĩa phanh|PASS||')],
    });

    fireEvent.click(screen.getByRole('button', { name: /Nghiệm thu kết quả/i }));
    await waitFor(() => expect(screen.getByText(/Đã nghiệm thu/)).toBeTruthy());
    expect(screen.getAllByRole('combobox').every((element) => (element as HTMLButtonElement).disabled)).toBe(true);
    expect(spies.patches).toHaveLength(1);
  });

  it('xin ý khách cho phát sinh rồi ghi nhận khách đồng ý', async () => {
    renderCard({ tasks: [diagnosisTask('t-brake', 'BRAKE')] });

    fireEvent.change(screen.getByPlaceholderText('VD: thay thêm lọc gió động cơ'), {
      target: { value: 'Thay thêm lọc gió' },
    });
    fireEvent.change(screen.getByPlaceholderText('500000'), { target: { value: '500000' } });
    fireEvent.click(screen.getByRole('button', { name: /Xin ý khách/i }));

    await waitFor(() => expect(spies.patches[0].workAuth).toHaveLength(1));
    expect(spies.patches[0].workAuth?.[0]).toMatchObject({
      reason: 'Thay thêm lọc gió',
      amount: 500_000,
      status: 'PENDING',
    });
    expect(spies.patches[0].workAuth?.[0].requestedAt).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Khách đồng ý/i }));
    await waitFor(() => expect(spies.patches[1].workAuth?.[0].status).toBe('APPROVED'));
    expect(spies.patches[1].workAuth?.[0].decidedAt).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Khách đồng ý', { selector: 'span' })).toBeTruthy());
  });

  it('khoá nhập liệu khi khách đã chốt chỉ kiểm tra', () => {
    renderCard({
      tasks: [diagnosisTask('t-brake', 'BRAKE')],
      initialMeta: { resolution: 'INSPECTION_ONLY', inspectionFee: 600_000 },
    });

    expect(screen.getByText('Khách đã chốt chỉ kiểm tra — kết quả được giữ nguyên.')).toBeTruthy();
    expect(screen.getAllByRole('combobox').every((element) => (element as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.getByRole('button', { name: /Đã chốt chỉ kiểm tra/i })).toHaveProperty('disabled', true);
  });

  it('lưu kết quả đồng thời ghi vào báo cáo kiểm tra của BE', async () => {
    api.getStaffInspectionReport.mockResolvedValue({
      id: 'report-1',
      jobCardId: 'job-1',
      inspectionPackageCode: 'TOPIC',
      status: 'SUBMITTED',
      items: [
        {
          id: 'ri-brake-1',
          systemGroupCode: 'BRAKE',
          itemCode: 'BRAKE-1',
          itemName: 'Độ dày má phanh, tình trạng đĩa phanh',
          status: 'PASS',
          findings: null,
        },
      ],
    });
    renderCard({ tasks: [diagnosisTask('t-brake', 'BRAKE')] });
    expect(await screen.findByText('Đạt', { selector: 'span' })).toBeTruthy();

    markFirstBrakeRowNeedsWork();
    fireEvent.click(screen.getByRole('button', { name: /Lưu kết quả kiểm tra/i }));

    await waitFor(() =>
      expect(api.updateStaffInspectionReportItem).toHaveBeenCalledWith('job-1', 'report-1', 'ri-brake-1', {
        status: 'NEEDS_WORK',
        findings: 'Má trước còn 2mm',
      }),
    );
    expect(api.updateStaffJobCardTask).toHaveBeenCalledTimes(1);
  });

  it('nghiệm thu quản đốc gọi API báo cáo BE khi báo cáo đã sẵn sàng và không ghi marker cũ', async () => {
    api.getStaffInspectionReport.mockResolvedValue({
      id: 'report-1',
      jobCardId: 'job-1',
      inspectionPackageCode: 'TOPIC',
      status: 'SUBMITTED',
      items: [
        {
          id: 'ri-brake-1',
          systemGroupCode: 'BRAKE',
          itemCode: 'BRAKE-1',
          itemName: 'Độ dày má phanh, tình trạng đĩa phanh',
          status: 'PASS',
          findings: '',
        },
      ],
    });
    renderCard({
      tasks: [diagnosisTask('t-brake', 'BRAKE', 'BRAKE|Độ dày má phanh, tình trạng đĩa phanh|PASS||')],
    });
    await waitFor(() => expect(api.getStaffInspectionReport).toHaveBeenCalledTimes(1));

    fireEvent.click(await screen.findByRole('button', { name: /Nghiệm thu kết quả/i }));
    await waitFor(() => expect(api.foremanAcceptStaffInspectionReport).toHaveBeenCalledWith('job-1', 'report-1'));
    await waitFor(() => expect(spies.onReload).toHaveBeenCalled());
    expect(spies.patches).toHaveLength(0);
  });

  it('tôn trọng cờ năng lực BE: chặn sửa/nghiệm thu khi canUpdateItems/canForemanAccept false', async () => {
    api.getStaffInspectionReport.mockResolvedValue({
      id: 'report-1',
      jobCardId: 'job-1',
      inspectionPackageCode: 'TOPIC',
      status: 'SUBMITTED',
      editable: true,
      canUpdateItems: false,
      canForemanAccept: false,
      canGenerateRepairTasks: false,
      canCheckout: false,
      items: [
        {
          id: 'ri-brake-1',
          systemGroupCode: 'BRAKE',
          itemCode: 'BRAKE-1',
          itemName: 'Độ dày má phanh, tình trạng đĩa phanh',
          status: 'PASS',
          findings: '',
        },
      ],
    });
    renderCard({
      tasks: [diagnosisTask('t-brake', 'BRAKE', 'BRAKE|Độ dày má phanh, tình trạng đĩa phanh|PASS||')],
    });
    expect(await screen.findByText(/Vai trò hiện tại không được nghiệm thu/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Lưu kết quả kiểm tra/i })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: /Nghiệm thu kết quả/i })).toHaveProperty('disabled', true);
  });

  it('chặn nghiệm thu báo cáo còn hạng mục NOT_CHECKED và hiển thị nhắc nhập đủ', async () => {
    api.getStaffInspectionReport.mockResolvedValue({
      id: 'report-1',
      jobCardId: 'job-1',
      inspectionPackageCode: 'TOPIC',
      status: 'SUBMITTED',
      canUpdateItems: true,
      canForemanAccept: true,
      items: [
        {
          id: 'ri-brake-1',
          systemGroupCode: 'BRAKE',
          itemCode: 'BRAKE-1',
          itemName: 'Độ dày má phanh, tình trạng đĩa phanh',
          status: 'NOT_CHECKED',
          findings: null,
        },
      ],
    });
    renderCard({ tasks: [diagnosisTask('t-brake', 'BRAKE')] });
    expect(
      await screen.findByText(/chưa\s+kiểm tra — cập nhật đủ trước khi quản đốc nghiệm thu/),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /Nghiệm thu kết quả/i })).toHaveProperty('disabled', true);
  });
});

describe('thẻ kiểm tra theo gói — chế độ kỹ thuật viên', () => {
  it('ẩn khối nghiệm thu/khách/uỷ quyền và không tạo task mới khi lưu kết quả', async () => {
    renderCard({ tasks: [], viewerRoles: ['TECHNICIAN'] });

    expect(screen.queryByRole('button', { name: /Nghiệm thu kết quả/i })).toBeNull();
    expect(screen.queryByText('Quyết định của khách sau kiểm tra')).toBeNull();
    expect(screen.queryByText('Uỷ quyền phát sinh giữa chừng')).toBeNull();
    expect(screen.queryByRole('button', { name: /Tạo .*hạng mục khách đã đồng ý/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Mở lại quyết định/i })).toBeNull();

    markFirstBrakeRowPass();
    fireEvent.click(screen.getByRole('button', { name: /Lưu kết quả kiểm tra/i }));

    await waitFor(() =>
      expect(spies.onNotify).toHaveBeenCalledWith('Đã lưu kết quả kiểm tra cho 1 nhóm hệ thống.'),
    );
    expect(api.createStaffJobTask).not.toHaveBeenCalled();
    expect(api.updateStaffJobCardTask).not.toHaveBeenCalled();
    // BLOCKER-2: TECHNICIAN không được gọi PATCH /job-cards/{id} (onPatchMeta) khi lưu kết quả.
    expect(spies.patches).toHaveLength(0);
  });

  it('lưu kết quả vào task DIAGNOSIS có sẵn bằng PATCH notes, không gọi POST tạo task', async () => {
    renderCard({ tasks: [diagnosisTask('t-brake', 'BRAKE')], viewerRoles: ['TECHNICIAN'] });

    markFirstBrakeRowPass();
    fireEvent.click(screen.getByRole('button', { name: /Lưu kết quả kiểm tra/i }));

    await waitFor(() => expect(api.updateStaffJobCardTask).toHaveBeenCalledTimes(1));
    const [jobCardId, taskId, payload] = api.updateStaffJobCardTask.mock.calls[0];
    expect(jobCardId).toBe('job-1');
    expect(taskId).toBe('t-brake');
    expect(payload.notes).toContain('[NHÓM:BRAKE]');
    expect(payload.notes).toContain('[KẾT QUẢ KIỂM TRA]');
    expect(api.createStaffJobTask).not.toHaveBeenCalled();
  });

  it('không chặn lưu báo cáo BE khi đồng bộ notes task bị từ chối và báo cáo đã tồn tại', async () => {
    api.getStaffInspectionReport.mockResolvedValue({
      id: 'report-1',
      jobCardId: 'job-1',
      inspectionPackageCode: 'TOPIC',
      status: 'SUBMITTED',
      canUpdateItems: true,
      items: [
        {
          id: 'ri-brake-1',
          systemGroupCode: 'BRAKE',
          itemCode: 'BRAKE-1',
          itemName: 'Độ dày má phanh, tình trạng đĩa phanh',
          status: 'NEEDS_WORK',
          findings: 'Má trước còn 2mm',
        },
      ],
    });
    api.updateStaffJobCardTask.mockRejectedValue(new Error('TECHNICIAN_NOTES_ONLY'));
    renderCard({ tasks: [diagnosisTask('t-brake', 'BRAKE')], viewerRoles: ['TECHNICIAN'] });

    await waitFor(() => expect(api.getStaffInspectionReport).toHaveBeenCalledTimes(1));
    expect(await screen.findByDisplayValue('Má trước còn 2mm')).toBeTruthy();
    chooseFirstBrakeRowStatus('Đạt');
    fireEvent.click(screen.getByRole('button', { name: /Lưu kết quả kiểm tra/i }));

    await waitFor(() =>
      expect(api.updateStaffInspectionReportItem).toHaveBeenCalledWith('job-1', 'report-1', 'ri-brake-1', {
        status: 'PASS',
        findings: 'Má trước còn 2mm',
      }),
    );
    expect(api.createStaffJobTask).not.toHaveBeenCalled();
  });

  it('HIGH-9: reset tasksCreatedAt khi meta.repairTasksAt bị xoá (sau đổi gói kiểm tra)', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const baseTasks = [
      diagnosisTask(
        't-brake',
        'BRAKE',
        'BRAKE|Độ dày má phanh, tình trạng đĩa phanh|NEEDS_WORK|Má trước còn 2mm|Má phanh trước; 1,5; 250.000',
      ),
    ];
    const renderWithMeta = (meta: FlowMeta) => (
      <QueryClientProvider client={client}>
        <InspectionFlowCard
          jobCardId="job-1"
          status="INSPECTING"
          packageCode="TOPIC"
          systems={['BRAKE']}
          tasks={baseTasks}
          meta={meta}
          viewerRoles={['SERVICE_ADVISOR']}
          onReload={spies.onReload}
          onNotify={spies.onNotify}
          onPatchMeta={async (next) => {
            spies.patches.push(next);
          }}
          onCompleteInspection={spies.onCompleteInspection}
          onOpenQuotation={spies.onOpenQuotation}
        />
      </QueryClientProvider>
    );

    const { rerender } = render(
      renderWithMeta({
        foremanAccepted: true,
        repairTasksAt: '2026-12-16T10:00:00+07:00',
        repairChoices: [{ groupCode: 'BRAKE', item: 'Độ dày má phanh, tình trạng đĩa phanh', status: 'APPROVED' }],
      }),
    );

    expect(screen.getByRole('button', { name: /Đã tạo hạng mục sửa/i })).toHaveProperty('disabled', true);

    rerender(
      renderWithMeta({
        foremanAccepted: true,
        repairTasksAt: undefined,
        repairChoices: [{ groupCode: 'BRAKE', item: 'Độ dày má phanh, tình trạng đĩa phanh', status: 'APPROVED' }],
      }),
    );

    const createAgain = await screen.findByRole('button', { name: /Tạo 1 hạng mục khách đã đồng ý/i });
    expect(createAgain).toHaveProperty('disabled', false);
  });

  it('HIGH-10: GENERAL_MANAGER chỉ xem, không có nút ghi meta hay tạo hạng mục sửa', () => {
    renderCard({
      tasks: [
        diagnosisTask(
          't-brake',
          'BRAKE',
          'BRAKE|Độ dày má phanh, tình trạng đĩa phanh|NEEDS_WORK|Má trước còn 2mm|Má phanh trước; 1,5; 250.000',
        ),
      ],
      initialMeta: {
        foremanAccepted: true,
        repairChoices: [{ groupCode: 'BRAKE', item: 'Độ dày má phanh, tình trạng đĩa phanh', status: 'APPROVED' }],
      },
      viewerRoles: ['GENERAL_MANAGER'],
    });

    expect(screen.getByRole('button', { name: /Tạo 1 hạng mục khách đã đồng ý/i })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: /Chốt chỉ kiểm tra/i })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: /Chốt đồng ý sửa/i })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: /Lưu phí/i })).toHaveProperty('disabled', true);
    expect(screen.queryByRole('button', { name: /Xin ý khách/i })).toBeNull();
  });
});
