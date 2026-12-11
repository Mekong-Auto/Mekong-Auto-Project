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
}));

vi.mock('@mekong/api-client', () => ({
  createStaffJobTask: api.createStaffJobTask,
  updateStaffJobCardTask: api.updateStaffJobCardTask,
}));

const spies = {
  onCompleteInspection: vi.fn(),
  onOpenQuotation: vi.fn(),
  onReload: vi.fn(),
  onNotify: vi.fn(),
  patches: [] as Partial<FlowMeta>[],
};

function diagnosisTask(id: string, groupCode: string): StaffJobTask {
  return {
    id,
    jobCardId: 'job-1',
    taskName: `Kiểm tra · ${groupCode}`,
    standardLaborHours: 0,
    hourlyRate: 0,
    status: 'DISPATCHED',
    taskType: 'DIAGNOSIS',
    approvalStatus: 'NOT_REQUIRED',
    notes: `[NHÓM:${groupCode}]\nGói: Chuyên đề · Nhóm: Phanh`,
  };
}

interface HarnessProps {
  tasks: StaffJobTask[];
  initialMeta?: FlowMeta;
  systems?: string[];
  status?: string;
}

function Harness({ tasks, initialMeta = {}, systems = ['BRAKE'], status = 'IN_PROGRESS' }: HarnessProps) {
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

function markFirstBrakeRowNeedsWork(note = 'Má trước còn 2mm', proposal = 'Má phanh trước | 1,5 | 250.000') {
  fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'NEEDS_WORK' } });
  fireEvent.change(screen.getByPlaceholderText('Hiện trạng / số đo / lưu ý'), { target: { value: note } });
  fireEvent.change(screen.getByPlaceholderText('Đề xuất sửa: Tên hạng mục | giờ công | đơn giá'), {
    target: { value: proposal },
  });
}

function markFirstBrakeRowPass() {
  fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'PASS' } });
}

beforeEach(() => {
  api.createStaffJobTask.mockReset().mockResolvedValue({});
  api.updateStaffJobCardTask.mockReset().mockResolvedValue({});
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

  it('tạo hạng mục sửa từ kết quả Cần xử lý và không tạo trùng khi bấm lại', async () => {
    renderCard({ tasks: [diagnosisTask('t-brake', 'BRAKE')], systems: ['BRAKE'] });

    markFirstBrakeRowNeedsWork();
    const createButton = screen.getByRole('button', { name: /Tạo 1 hạng mục sửa từ kết quả/i });
    fireEvent.click(createButton);

    await waitFor(() => expect(api.createStaffJobTask).toHaveBeenCalledTimes(1));
    const [jobCardId, payload] = api.createStaffJobTask.mock.calls[0];
    expect(jobCardId).toBe('job-1');
    expect(payload).toMatchObject({
      taskName: 'Má phanh trước',
      standardLaborHours: 1.5,
      hourlyRate: 250_000,
      taskType: 'REPAIR',
      approvalStatus: 'NOT_REQUIRED',
      sourceType: 'DIAGNOSIS_FINDING',
    });
    expect(payload.notes).toContain('Từ kết quả kiểm tra · Phanh');
    expect(payload.notes).toContain('Hiện trạng: Má trước còn 2mm');

    const doneButton = await screen.findByRole('button', { name: /Đã tạo hạng mục sửa/i });
    expect(doneButton).toHaveProperty('disabled', true);
    fireEvent.click(doneButton);
    expect(api.createStaffJobTask).toHaveBeenCalledTimes(1);
  });

  it('chốt "Chỉ kiểm tra" thu đủ giá gói và gọi hoàn tất kiểm tra', async () => {
    renderCard({ tasks: [diagnosisTask('t-brake', 'BRAKE')] });
    markFirstBrakeRowPass();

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

  it('chốt "Đồng ý sửa" áp giảm 50% của gói Chuyên đề và mở báo giá', async () => {
    renderCard({ tasks: [diagnosisTask('t-brake', 'BRAKE')] });
    markFirstBrakeRowPass();

    fireEvent.click(screen.getByRole('button', { name: /Chốt đồng ý sửa/i }));

    await waitFor(() => expect(spies.onOpenQuotation).toHaveBeenCalledTimes(1));
    expect(spies.onCompleteInspection).not.toHaveBeenCalled();
    expect(spies.patches[0]).toMatchObject({ resolution: 'REPAIR', inspectionFee: 300_000 });
  });

  it('ghi nhận nghiệm thu quản đốc và phí thu thực tế', async () => {
    renderCard({ tasks: [diagnosisTask('t-brake', 'BRAKE')] });
    markFirstBrakeRowPass();

    fireEvent.click(screen.getByRole('button', { name: /Nghiệm thu kết quả/i }));
    await waitFor(() => expect(spies.patches[0]).toMatchObject({ foremanAccepted: true }));
    expect(spies.patches[0].foremanAcceptedAt).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('600000'), { target: { value: '450.000' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phí/i }));
    await waitFor(() => expect(spies.patches[1]).toEqual({ inspectionFee: 450_000 }));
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
    expect(screen.getAllByRole('combobox').every((element) => (element as HTMLSelectElement).disabled)).toBe(true);
    expect(screen.getByRole('button', { name: /Đã chốt chỉ kiểm tra/i })).toHaveProperty('disabled', true);
  });
});
