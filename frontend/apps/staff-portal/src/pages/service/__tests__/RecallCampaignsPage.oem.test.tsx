/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError, type StaffRecallCampaign } from '@mekong/api-client';
import { RecallCampaignsPage } from '../RecallCampaignsPage';

const api = vi.hoisted(() => ({
  listStaffRecallCampaigns: vi.fn(),
  listStaffRecallVins: vi.fn(),
  syncStaffRecallCampaignsFromOem: vi.fn(),
  createStaffRecallCampaign: vi.fn(),
  inviteStaffRecallVins: vi.fn(),
  checkStaffRecallByVin: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: { id: 'u-1', fullName: 'Cố vấn', roles: ['SERVICE_ADVISOR'] } as Record<string, unknown>,
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ user: authState.user }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function campaign(overrides: Partial<StaffRecallCampaign> = {}): StaffRecallCampaign {
  return {
    id: 'camp-1',
    campaignCode: 'R26',
    title: 'Thay cụm cảm biến túi khí',
    defaultTaskName: 'Thay cụm cảm biến túi khí hành khách',
    status: 'ACTIVE',
    createdAt: '2026-12-01T08:00:00+07:00',
    remedyType: 'REPLACE_ALL',
    ...overrides,
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <RecallCampaignsPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  authState.user = { id: 'u-1', fullName: 'Cố vấn', roles: ['SERVICE_ADVISOR'] };
  api.listStaffRecallCampaigns.mockReset().mockResolvedValue([campaign()]);
  api.listStaffRecallVins.mockReset().mockResolvedValue([]);
  api.syncStaffRecallCampaignsFromOem.mockReset().mockResolvedValue({
    campaign: campaign(),
    vinsAdded: 2,
    totalVins: 5,
  });
  api.createStaffRecallCampaign.mockReset();
  api.inviteStaffRecallVins.mockReset();
  api.checkStaffRecallByVin.mockReset();
});

afterEach(cleanup);

describe('RecallCampaignsPage — đồng bộ chiến dịch từ OEM', () => {
  it('SERVICE_ADVISOR thấy nút, gọi sync-oem, báo số VIN thêm/tổng và refresh danh sách', async () => {
    renderPage();
    await screen.findAllByText('Thay cụm cảm biến túi khí');

    const syncButton = screen.getByRole('button', { name: /Đồng bộ từ hãng/i });
    await waitFor(() => expect(syncButton).toHaveProperty('disabled', false));
    fireEvent.click(syncButton);

    await waitFor(() => expect(api.syncStaffRecallCampaignsFromOem).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText('Đã đồng bộ R26 từ hãng: thêm 2 VIN, tổng 5 VIN.'),
    ).toBeTruthy();
    await waitFor(() =>
      expect(api.listStaffRecallCampaigns.mock.calls.length).toBeGreaterThanOrEqual(2),
    );
  });

  it('vai trò không thuộc SYNC_OEM_ROLES không thấy nút đồng bộ', async () => {
    authState.user = { id: 'u-2', fullName: 'KTV', roles: ['TECHNICIAN'] };
    renderPage();
    await screen.findAllByText('Thay cụm cảm biến túi khí');

    expect(screen.queryByRole('button', { name: /Đồng bộ từ hãng/i })).toBeNull();
  });

  it('lỗi 502 từ OEM hiển thị thông điệp thân thiện, giữ nguyên danh sách chiến dịch', async () => {
    api.syncStaffRecallCampaignsFromOem.mockRejectedValue(
      new ApiError(502, 'Bad Gateway', { code: 'OEM_WARRANTY_UNAVAILABLE' }),
    );
    renderPage();
    await screen.findAllByText('Thay cụm cảm biến túi khí');

    const syncButton = screen.getByRole('button', { name: /Đồng bộ từ hãng/i });
    await waitFor(() => expect(syncButton).toHaveProperty('disabled', false));
    fireEvent.click(syncButton);

    expect(
      await screen.findByText(
        'Không kết nối được hệ thống triệu hồi của hãng (OEM) hoặc dữ liệu hãng trả về không hợp lệ. Chiến dịch giữ nguyên, thử lại sau ít phút.',
      ),
    ).toBeTruthy();
    expect(screen.getAllByText('Thay cụm cảm biến túi khí').length).toBeGreaterThan(0);
  });

  it('HIGH-6 & EXTRA-1: click chip triệu hồi khớp cả theo campaignCode; phân quyền đúng Nhập chiến dịch và Mời/Tra VIN', async () => {
    api.listStaffRecallCampaigns.mockResolvedValue([
      campaign({ id: 'camp-1', campaignCode: 'R26', title: 'Chiến dịch 1' }),
      campaign({ id: 'camp-2', campaignCode: 'RC-2026-99', title: 'Chiến dịch 2' }),
    ]);
    api.checkStaffRecallByVin.mockResolvedValue({
      vin: 'RL4BZ3CDX00000010',
      recallFound: true,
      campaigns: [
        {
          id: 'RC-2026-99',
          campaignCode: 'RC-2026-99',
          title: 'Chiến dịch 2',
          defaultTaskName: 'Thay bơm xăng',
          status: 'ACTIVE',
          createdAt: '',
        },
      ],
    });
    renderPage();
    await screen.findAllByText('Chiến dịch 1');

    // SERVICE_ADVISOR không thuộc CREATE_CAMPAIGN_ROLES nên không thấy Nhập chiến dịch.
    expect(screen.queryByRole('button', { name: /Nhập chiến dịch/i })).toBeNull();

    fireEvent.change(screen.getByPlaceholderText('17 ký tự VIN'), {
      target: { value: 'RL4BZ3CDX00000010' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Kiểm tra$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /RC-2026-99/ }));

    await waitFor(() => expect(api.listStaffRecallVins).toHaveBeenCalledWith('camp-2'));
  });

  it('EXTRA-1: GENERAL_MANAGER thấy Nhập chiến dịch nhưng không thấy Tra VIN theo chiến dịch và nút Mời', async () => {
    authState.user = { id: 'u-gm', fullName: 'Giám đốc', roles: ['GENERAL_MANAGER'] };
    api.listStaffRecallVins.mockResolvedValue([
      { id: 'v1', vin: 'RL4BZ3CDX00000010', invited: false, resolved: false },
    ]);
    renderPage();
    await screen.findAllByText('Thay cụm cảm biến túi khí');

    expect(screen.getByRole('button', { name: /Nhập chiến dịch/i })).toBeTruthy();
    expect(screen.queryByText('Tra VIN theo chiến dịch')).toBeNull();
    expect(screen.queryByRole('button', { name: /Mời tất cả chưa gửi/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mời' })).toBeNull();
  });
});
