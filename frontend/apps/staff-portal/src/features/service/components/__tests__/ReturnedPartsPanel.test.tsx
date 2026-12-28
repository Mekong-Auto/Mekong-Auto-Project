/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '@mekong/api-client';
import { ReturnedPartsPanel } from '../ReturnedPartsPanel';

const api = vi.hoisted(() => ({
  listStaffWarrantyReturnedParts: vi.fn(),
  listStaffWarrantyReturnedPartsByClaim: vi.fn(),
  createStaffWarrantyReturnedPart: vi.fn(),
  createStaffWarrantyReturnedPartForClaim: vi.fn(),
  updateStaffWarrantyReturnedPartStatus: vi.fn(),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function renderPanel() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ReturnedPartsPanel claimId={7} canManage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.listStaffWarrantyReturnedParts.mockReset();
  api.listStaffWarrantyReturnedPartsByClaim.mockReset();
  api.createStaffWarrantyReturnedPart.mockReset();
  api.createStaffWarrantyReturnedPartForClaim.mockReset();
  api.updateStaffWarrantyReturnedPartStatus.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('ReturnedPartsPanel — lỗi tải và thử lại', () => {
  it('hiển thị lỗi thân thiện kèm nút Thử lại và tải được dữ liệu sau khi bấm lại', async () => {
    api.listStaffWarrantyReturnedPartsByClaim
      .mockRejectedValueOnce(new ApiError(503, 'Service unavailable'))
      .mockResolvedValueOnce([]);

    renderPanel();

    expect(await screen.findByText(/Hệ thống xưởng đang gián đoạn/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByText('Chưa ghi nhận phụ tùng thu hồi.')).toBeTruthy();
    expect(api.listStaffWarrantyReturnedPartsByClaim).toHaveBeenCalledTimes(2);
  });

  it('sau 8 giây vẫn chưa có dữ liệu thì báo tải quá lâu và cho phép thử lại', async () => {
    api.listStaffWarrantyReturnedPartsByClaim.mockImplementation(
      () => new Promise(() => undefined),
    );
    vi.useFakeTimers();
    renderPanel();

    expect(screen.getByText('Đang tải phụ tùng thu hồi…')).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(8000);
    });
    expect(screen.getByText('Tải phụ tùng thu hồi quá lâu…')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeTruthy();
  });
});
