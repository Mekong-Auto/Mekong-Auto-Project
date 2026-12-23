/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as authModule from '@mekong/auth';
import { PartsAssistantDrawer } from '../components/PartsAssistantDrawer';
import { canUsePartsAssistant, canUsePartsInventoryTools } from '../hooks/use-parts-assistant';
import * as assistantApi from '../services/parts-assistant-api';

function mockAuthRoles(roles: string[], accessToken = 'jwt-test-token') {
  vi.spyOn(authModule, 'useAuth').mockReturnValue({
    session: {
      accessToken,
      user: {
        id: 'user-1',
        username: 'staff.test',
        displayName: 'Staff Test',
        roles,
        permissions: [],
      },
    },
    user: {
      id: 'user-1',
      username: 'staff.test',
      displayName: 'Staff Test',
      roles,
      permissions: [],
    },
    isAuthenticated: true,
    isInitializing: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    signOutAll: vi.fn(),
  });
}

function renderDrawer() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <PartsAssistantDrawer />
    </QueryClientProvider>,
  );
}

describe('PartsAssistantDrawer role helpers', () => {
  it('allows only WAREHOUSE_STAFF, TECHNICIAN, SERVICE_ADVISOR, and WARRANTY_SPECIALIST (with optional ROLE_ prefix)', () => {
    expect(canUsePartsAssistant(['WAREHOUSE_STAFF'])).toBe(true);
    expect(canUsePartsAssistant(['TECHNICIAN'])).toBe(true);
    expect(canUsePartsAssistant(['ROLE_TECHNICIAN'])).toBe(true);
    expect(canUsePartsAssistant(['SERVICE_ADVISOR'])).toBe(true);
    expect(canUsePartsAssistant(['WARRANTY_SPECIALIST'])).toBe(true);
    expect(canUsePartsAssistant(['ROLE_WARRANTY_SPECIALIST'])).toBe(true);

    expect(canUsePartsAssistant(['CAR_SALES_STAFF'])).toBe(false);
    expect(canUsePartsAssistant(['FINANCE_CASHIER'])).toBe(false);
    expect(canUsePartsAssistant(['VEHICLE_WAREHOUSE'])).toBe(false);
    expect(canUsePartsAssistant(['GENERAL_MANAGER'])).toBe(false);
    expect(canUsePartsAssistant(['CUSTOMER'])).toBe(false);
    expect(canUsePartsAssistant([])).toBe(false);
  });

  it('grants inventory summary prompts to WAREHOUSE_STAFF and SERVICE_ADVISOR, not TECHNICIAN or WARRANTY_SPECIALIST', () => {
    expect(canUsePartsInventoryTools(['WAREHOUSE_STAFF'])).toBe(true);
    expect(canUsePartsInventoryTools(['SERVICE_ADVISOR'])).toBe(true);
    expect(canUsePartsInventoryTools(['TECHNICIAN'])).toBe(false);
    expect(canUsePartsInventoryTools(['WARRANTY_SPECIALIST'])).toBe(false);
  });
});

describe('PartsAssistantDrawer', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAuthRoles(['WAREHOUSE_STAFF']);
  });

  afterEach(() => {
    cleanup();
  });

  it('stays hidden when feature flag is disabled on health endpoint', async () => {
    const healthSpy = vi
      .spyOn(assistantApi, 'checkPartsAssistantHealth')
      .mockResolvedValue({ status: 'UP', enabled: false });

    renderDrawer();

    await waitFor(() => expect(healthSpy).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('button', { name: /Mở trợ lý AI phụ tùng/i })).toBeNull();
  });

  it.each([['CAR_SALES_STAFF'], ['FINANCE_CASHIER'], ['GENERAL_MANAGER']])(
    'stays hidden and skips health call for unauthorized role %s',
    async (role) => {
      mockAuthRoles([role]);
      const healthSpy = vi
        .spyOn(assistantApi, 'checkPartsAssistantHealth')
        .mockResolvedValue({ status: 'UP', enabled: true });

      renderDrawer();

      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(healthSpy).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: /Mở trợ lý AI phụ tùng/i })).toBeNull();
    },
  );

  it.each([['TECHNICIAN'], ['WARRANTY_SPECIALIST']])(
    'renders for %s with catalog/warranty-safe quick prompts (no low-stock inventory prompt)',
    async (role) => {
      mockAuthRoles([role]);
      vi.spyOn(assistantApi, 'checkPartsAssistantHealth').mockResolvedValue({
        status: 'UP',
        enabled: true,
      });

      renderDrawer();

      fireEvent.click(await screen.findByRole('button', { name: /Mở trợ lý AI phụ tùng/i }));
      expect(screen.getByRole('button', { name: /Xem thông tin bảo hành và giá bán/i })).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Liệt kê các phụ tùng đang sắp hết hàng/i })).toBeNull();
    },
  );

  it('renders for SERVICE_ADVISOR with full warehouse/service quick prompts', async () => {
    mockAuthRoles(['SERVICE_ADVISOR']);
    vi.spyOn(assistantApi, 'checkPartsAssistantHealth').mockResolvedValue({
      status: 'UP',
      enabled: true,
    });

    renderDrawer();

    fireEvent.click(await screen.findByRole('button', { name: /Mở trợ lý AI phụ tùng/i }));
    expect(screen.getByRole('button', { name: /Liệt kê các phụ tùng đang sắp hết hàng/i })).toBeTruthy();
  });

  it('stays hidden cleanly when health endpoint fails', async () => {
    const healthSpy = vi
      .spyOn(assistantApi, 'checkPartsAssistantHealth')
      .mockRejectedValue(new assistantApi.PartsAssistantApiError('Offline', 0, 'NETWORK'));

    renderDrawer();

    await waitFor(() => expect(healthSpy).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('button', { name: /Mở trợ lý AI phụ tùng/i })).toBeNull();
  });

  it('opens drawer, sustains multi-turn conversation_id, and resets on "Hội thoại mới"', async () => {
    vi.spyOn(assistantApi, 'checkPartsAssistantHealth').mockResolvedValue({
      status: 'UP',
      enabled: true,
    });
    const sendSpy = vi
      .spyOn(assistantApi, 'sendPartsAssistantMessage')
      .mockResolvedValueOnce({
        conversation_id: 'conv-ui-1',
        answer: 'Lọc gió động cơ PT-001 còn 12 cái tại KHO-A-01.',
        status: 'ok',
      })
      .mockResolvedValueOnce({
        conversation_id: 'conv-ui-1',
        answer: 'Mã thay thế PT-002 còn 5 cái.',
        status: 'ok',
      });

    renderDrawer();

    const launcher = await screen.findByRole('button', { name: /Mở trợ lý AI phụ tùng/i });
    fireEvent.click(launcher);

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Chỉ đọc')).toBeTruthy();

    const input = screen.getByLabelText(/Nhập câu hỏi tra cứu phụ tùng/i) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'Tìm lọc gió động cơ' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu hỏi/i }));

    expect(await screen.findByText(/Lọc gió động cơ PT-001 còn 12 cái/i)).toBeTruthy();
    expect(sendSpy).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        message: 'Tìm lọc gió động cơ',
        conversationId: null,
        accessToken: 'jwt-test-token',
      }),
    );

    fireEvent.change(input, { target: { value: 'Có mã thay thế không?' } });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: false });

    expect(await screen.findByText(/Mã thay thế PT-002 còn 5 cái/i)).toBeTruthy();
    expect(sendSpy).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        message: 'Có mã thay thế không?',
        conversationId: 'conv-ui-1',
        accessToken: 'jwt-test-token',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: /Hội thoại mới/i }));
    expect(screen.queryByText(/Lọc gió động cơ PT-001/i)).toBeNull();
    expect(screen.getByText(/Gợi ý tra cứu nhanh/i)).toBeTruthy();
  });

  it('sends quick suggestion prompt on click and surfaces degraded status alerts', async () => {
    vi.spyOn(assistantApi, 'checkPartsAssistantHealth').mockResolvedValue({
      status: 'UP',
      enabled: true,
    });
    const sendSpy = vi
      .spyOn(assistantApi, 'sendPartsAssistantMessage')
      .mockResolvedValueOnce({
        conversation_id: 'conv-ui-2',
        answer: 'Trợ lý AI phản hồi quá thời gian cho phép. Vui lòng thử lại sau.',
        status: 'llm_timeout',
      });

    renderDrawer();

    fireEvent.click(await screen.findByRole('button', { name: /Mở trợ lý AI phụ tùng/i }));
    fireEvent.click(screen.getByRole('button', { name: /Liệt kê các phụ tùng đang sắp hết hàng/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('quá thời gian cho phép');
    expect(sendSpy).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Liệt kê các phụ tùng đang sắp hết hàng' }),
    );
  });

  it('hides drawer when backend responds with 503 DISABLED', async () => {
    vi.spyOn(assistantApi, 'checkPartsAssistantHealth').mockResolvedValue({
      status: 'UP',
      enabled: true,
    });
    vi.spyOn(assistantApi, 'sendPartsAssistantMessage').mockRejectedValue(
      new assistantApi.PartsAssistantApiError(
        'Trợ lý AI phụ tùng hiện đang tắt hoặc tạm thời không khả dụng.',
        503,
        'DISABLED',
      ),
    );

    renderDrawer();

    fireEvent.click(await screen.findByRole('button', { name: /Mở trợ lý AI phụ tùng/i }));
    const input = screen.getByLabelText(/Nhập câu hỏi tra cứu phụ tùng/i);
    fireEvent.change(input, { target: { value: 'Kiểm tra kho' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu hỏi/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.queryByRole('button', { name: /Mở trợ lý AI phụ tùng/i })).toBeNull();
    });
  });

  it('closes drawer with Escape key and restores focus to launcher', async () => {
    vi.spyOn(assistantApi, 'checkPartsAssistantHealth').mockResolvedValue({
      status: 'UP',
      enabled: true,
    });

    renderDrawer();

    const launcher = await screen.findByRole('button', { name: /Mở trợ lý AI phụ tùng/i });
    fireEvent.click(launcher);
    expect(screen.getByRole('dialog')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(launcher);
  });

  it('renders safe markdown, deduplicated tool-source badges, and copy action without XSS', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    vi.spyOn(assistantApi, 'checkPartsAssistantHealth').mockResolvedValue({
      status: 'UP',
      enabled: true,
    });
    vi.spyOn(assistantApi, 'sendPartsAssistantMessage').mockResolvedValueOnce({
      conversation_id: 'conv-md-1',
      answer: [
        'Kết quả cho **Lọc gió**:',
        '- Mã `PT-001` còn **10 cái**',
        '- <script>alert("xss")</script>',
      ].join('\n'),
      status: 'ok',
      tools_used: ['get_part_by_code', 'get_part_by_id', 'list_reorder_suggestions', 'preview_job_card_parts'],
    });

    renderDrawer();

    fireEvent.click(await screen.findByRole('button', { name: /Mở trợ lý AI phụ tùng/i }));
    fireEvent.click(screen.getByRole('button', { name: /Xem đề xuất đặt hàng bổ sung/i }));

    expect(await screen.findByText('PT-001')).toBeTruthy();
    expect(document.querySelector('code')?.textContent).toBe('PT-001');
    expect(document.querySelectorAll('strong').length).toBeGreaterThanOrEqual(2);
    expect(document.querySelectorAll('li').length).toBe(2);
    expect(document.querySelector('script')).toBeNull();
    expect(screen.getByText(/<script>alert\("xss"\)<\/script>/)).toBeTruthy();

    expect(screen.getAllByText('Chi tiết phụ tùng')).toHaveLength(1);
    expect(screen.getByText('Đề xuất đặt hàng')).toBeTruthy();
    expect(screen.getByText('Kiểm tra đủ hàng Job Card')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Sao chép/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Đã sao chép')).toBeTruthy();
  });

  it('retries the failed prompt when clicking "Thử lại" after a transient error', async () => {
    vi.spyOn(assistantApi, 'checkPartsAssistantHealth').mockResolvedValue({
      status: 'UP',
      enabled: true,
    });
    const sendSpy = vi
      .spyOn(assistantApi, 'sendPartsAssistantMessage')
      .mockRejectedValueOnce(new assistantApi.PartsAssistantApiError('Mất kết nối', 0, 'NETWORK'))
      .mockResolvedValueOnce({
        conversation_id: 'conv-retry-1',
        answer: 'Đã tra cứu thành công.',
        status: 'ok',
        tools_used: ['check_inventory'],
      });

    renderDrawer();

    fireEvent.click(await screen.findByRole('button', { name: /Mở trợ lý AI phụ tùng/i }));
    const input = screen.getByLabelText(/Nhập câu hỏi tra cứu phụ tùng/i);
    fireEvent.change(input, { target: { value: 'Kiểm tra lọc dầu' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu hỏi/i }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    expect(await screen.findByText('Đã tra cứu thành công.')).toBeTruthy();
    expect(sendSpy).toHaveBeenCalledTimes(2);
    expect(sendSpy).toHaveBeenNthCalledWith(2, expect.objectContaining({ message: 'Kiểm tra lọc dầu' }));
  });
});
