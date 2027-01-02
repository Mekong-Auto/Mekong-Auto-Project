/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { CurrentUser, PartSummaryDTO } from '@mekong/types';
import { PartOrderModal } from '../PartOrderModal';
import { isValidVietnameseMobilePhone } from '../../lib/part-order-validation';
import * as partsService from '../../services/parts';

const mockUseAuth = vi.fn();

vi.mock('@mekong/auth', () => ({
  useAuth: () => mockUseAuth(),
}));

const loggedInCustomer: CurrentUser = {
  id: '11111111-1111-4111-8111-111111111201',
  username: 'kh.nguyenvanan',
  displayName: 'Nguyễn Văn An',
  email: 'nguyenvanan.bh@gmail.com',
  phone: '0908111222',
  userType: 'CUSTOMER',
  roles: ['CUSTOMER'],
  permissions: [],
};

const mockPart: PartSummaryDTO = {
  partId: 'part-001',
  partNumber: 'PT-000001',
  partName: '[Vios] Bộ má phanh trước chính hãng - Akebono',
  unit: 'Bộ',
  retailPrice: 1850000,
  minSafetyStock: 5,
  quantityOnHand: 20,
  quantityReserved: 2,
  quantityAvailable: 18,
  stockStatus: 'IN_STOCK',
  status: 'ACTIVE',
};

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

describe('PartOrderModal & Vietnamese phone validation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
    mockUseAuth.mockReturnValue({
      session: null,
      user: null,
      isAuthenticated: false,
      isInitializing: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
      signOutAll: vi.fn(),
    });
  });

  afterEach(() => {
    cleanup();
  });

  it.each([
    ['OUT_OF_STOCK', 0, 'Tạm hết hàng'],
    ['IN_STOCK', 0, 'Tạm hết hàng'],
    ['OUT_OF_STOCK', 2, 'Tạm hết hàng'],
    ['NO_INVENTORY_RECORD', 0, 'Chưa rõ tồn kho'],
  ] as const)('khóa đặt hàng khi %s với số lượng %i', (stockStatus, quantityAvailable, label) => {
    const part = { ...mockPart, partNumber: 'AIRBAG-MODULE-01', unit: 'Cụm', stockStatus, quantityAvailable };
    render(<PartOrderModal part={part} initialOrderType="service" onClose={vi.fn()} />);
    expect(screen.getByText(label)).toBeDefined();
    expect(screen.queryByText('Còn 0 Cụm')).toBeNull();
    expect((screen.getByRole('button', { name: /Xác nhận đặt phụ tùng/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('giữ thông tin khách và yêu cầu giảm số lượng khi tồn kho giảm', () => {
    const renderOrder = (part: PartSummaryDTO) => (
      <PartOrderModal part={part} initialOrderType="pickup" onClose={vi.fn()} />
    );
    const { rerender } = render(renderOrder(mockPart));
    const name = screen.getByLabelText(/Họ và tên của bạn/i) as HTMLInputElement;
    const qty = screen.getByRole('spinbutton') as HTMLInputElement;
    fireEvent.change(name, { target: { value: 'Nguyễn Văn A' } });
    fireEvent.change(qty, { target: { value: '3' } });
    rerender(renderOrder({ ...mockPart, stockStatus: 'LOW_STOCK', quantityAvailable: 2 }));
    expect(screen.getByText('Còn 2 Bộ')).toBeDefined();
    expect(name.value).toBe('Nguyễn Văn A');
    expect(qty.max).toBe('2');
    const confirm = screen.getByRole('button', { name: /Xác nhận đặt phụ tùng/i }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(qty, { target: { value: '2' } });
    expect(confirm.disabled).toBe(false);
  });

  it('validates active 10-digit Vietnamese mobile prefixes accurately', () => {
    // Valid 10-digit Vietnamese numbers
    expect(isValidVietnameseMobilePhone('0912345678')).toBe(true);
    expect(isValidVietnameseMobilePhone('0912 345 678')).toBe(true);
    expect(isValidVietnameseMobilePhone('0321234567')).toBe(true);
    expect(isValidVietnameseMobilePhone('0561234567')).toBe(true);
    expect(isValidVietnameseMobilePhone('0701234567')).toBe(true);
    expect(isValidVietnameseMobilePhone('0861234567')).toBe(true);
    expect(isValidVietnameseMobilePhone('0991234567')).toBe(true);

    // Invalid numbers (wrong length, old/invalid prefix, non-digits)
    expect(isValidVietnameseMobilePhone('091234567')).toBe(false); // 9 digits
    expect(isValidVietnameseMobilePhone('09123456789')).toBe(false); // 11 digits
    expect(isValidVietnameseMobilePhone('0123456789')).toBe(false); // legacy 01x prefix
    expect(isValidVietnameseMobilePhone('0241234567')).toBe(false); // landline 02x
    expect(isValidVietnameseMobilePhone('0951234567')).toBe(false); // inactive 095
    expect(isValidVietnameseMobilePhone('1912345678')).toBe(false); // missing leading 0
  });

  it('requires all fields to be filled when submitting service order', () => {
    render(<PartOrderModal part={mockPart} initialOrderType="service" onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt phụ tùng/i }));

    expect(screen.getByText('Vui lòng nhập họ và tên đầy đủ.')).toBeDefined();
    expect(screen.getByText('Vui lòng nhập số điện thoại.')).toBeDefined();
    expect(screen.getByText('Vui lòng nhập biển số và dòng xe.')).toBeDefined();
    expect(screen.getByText('Vui lòng chọn ngày hẹn mong muốn.')).toBeDefined();
    expect(screen.queryByText('Yêu cầu đã được tiếp nhận!')).toBeNull();
  });

  it('rejects non-10-digit or invalid Vietnamese mobile prefixes on submit', () => {
    render(<PartOrderModal part={mockPart} initialOrderType="pickup" onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/Họ và tên của bạn/i), {
      target: { value: 'Nguyễn Văn A' },
    });
    fireEvent.change(screen.getByLabelText(/Biển số \/ Dòng xe/i), {
      target: { value: 'Vios 60A-123.45' },
    });

    // 9 digits
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '091234567' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt phụ tùng/i }));
    expect(screen.getByText('Số điện thoại bắt buộc phải có đúng 10 chữ số.')).toBeDefined();

    // Invalid prefix 012
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '0123456789' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt phụ tùng/i }));
    expect(screen.getByText(/Đầu số không đúng quy chuẩn di động Việt Nam hiện nay/i)).toBeDefined();
  });

  it('prompts guest user to log in before submitting an order', () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<PartOrderModal part={mockPart} initialOrderType="service" onClose={onClose} />} />
          <Route path="/login" element={<h1>Đăng nhập tài khoản</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;

    fireEvent.change(screen.getByLabelText(/Họ và tên của bạn/i), {
      target: { value: 'Nguyễn Văn An' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '0912 345 678' },
    });
    fireEvent.change(screen.getByLabelText(/Biển số \/ Dòng xe/i), {
      target: { value: 'Vios 60A-123.45' },
    });
    fireEvent.change(screen.getByLabelText(/Ngày hẹn mong muốn/i), {
      target: { value: todayStr },
    });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt phụ tùng/i }));

    expect(screen.getByRole('alert').textContent).toContain('Vui lòng đăng nhập tài khoản khách hàng');
    expect(screen.queryByText('Yêu cầu đã được tiếp nhận!')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.getByRole('heading', { name: 'Đăng nhập tài khoản' })).toBeDefined();
  });

  it('auto-fills logged-in customer info by default and submits to backend API', async () => {
    const createSpy = vi.spyOn(partsService, 'createCustomerPartOrder').mockResolvedValue({
      orderId: 'ord-001',
      orderNumber: 'PTORD-20261207-ABC123',
      customerId: loggedInCustomer.id,
      partId: mockPart.partId,
      partNumber: mockPart.partNumber,
      partName: mockPart.partName,
      unitPrice: mockPart.retailPrice,
      quantity: 1,
      totalAmount: mockPart.retailPrice,
      orderType: 'PICKUP',
      contactName: 'Nguyễn Văn An',
      contactPhone: '0908111222',
      vehicleInfo: 'Camry 60A-123.45',
      appointmentDate: null,
      notes: null,
      status: 'PENDING',
      cancelReason: null,
      createdAt: '2026-12-07T06:00:00Z',
      updatedAt: '2026-12-07T06:00:00Z',
    });

    mockUseAuth.mockReturnValue({
      session: { accessToken: 'tok', user: loggedInCustomer },
      user: loggedInCustomer,
      isAuthenticated: true,
      isInitializing: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
      signOutAll: vi.fn(),
    });

    render(<PartOrderModal part={mockPart} initialOrderType="pickup" onClose={vi.fn()} />);

    const nameInput = screen.getByLabelText(/Họ và tên của bạn/i) as HTMLInputElement;
    const phoneInput = screen.getByLabelText(/Số điện thoại/i) as HTMLInputElement;
    expect(nameInput.value).toBe('Nguyễn Văn An');
    expect(phoneInput.value).toBe('0908111222');
    expect(nameInput.readOnly).toBe(true);
    expect(phoneInput.readOnly).toBe(true);

    fireEvent.change(screen.getByLabelText(/Biển số \/ Dòng xe/i), {
      target: { value: 'Camry 60A-123.45' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt phụ tùng/i }));

    await waitFor(() => {
      expect(screen.getByText('Yêu cầu đã được tiếp nhận!')).toBeDefined();
    });
    expect(createSpy).toHaveBeenCalledWith(
      'tok',
      expect.objectContaining({
        customerId: loggedInCustomer.id,
        partId: mockPart.partId,
        contactName: 'Nguyễn Văn An',
        contactPhone: '0908111222',
        vehicleInfo: 'Camry 60A-123.45',
      }),
    );
    expect(screen.getByText(/PTORD-20261207-ABC123/)).toBeDefined();
    expect(screen.getByText('0908111222')).toBeDefined();
  });

  it('allows adding custom recipient contact, saving it, and switching back to default account', async () => {
    vi.spyOn(partsService, 'createCustomerPartOrder').mockResolvedValue({
      orderId: 'ord-002',
      orderNumber: 'PTORD-20261207-XYZ999',
      customerId: loggedInCustomer.id,
      partId: mockPart.partId,
      partNumber: mockPart.partNumber,
      partName: mockPart.partName,
      unitPrice: mockPart.retailPrice,
      quantity: 1,
      totalAmount: mockPart.retailPrice,
      orderType: 'PICKUP',
      contactName: 'Trần Thị Bình',
      contactPhone: '0912345678',
      vehicleInfo: 'Vios 51H-999.88',
      appointmentDate: null,
      notes: null,
      status: 'PENDING',
      cancelReason: null,
      createdAt: '2026-12-07T06:00:00Z',
      updatedAt: '2026-12-07T06:00:00Z',
    });

    mockUseAuth.mockReturnValue({
      session: { accessToken: 'tok', user: loggedInCustomer },
      user: loggedInCustomer,
      isAuthenticated: true,
      isInitializing: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
      signOutAll: vi.fn(),
    });

    const { rerender } = render(
      <PartOrderModal part={mockPart} initialOrderType="pickup" onClose={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Thêm tên & SĐT khác/i }));

    const nameInput = screen.getByLabelText(/Họ và tên của bạn/i) as HTMLInputElement;
    const phoneInput = screen.getByLabelText(/Số điện thoại/i) as HTMLInputElement;
    expect(nameInput.value).toBe('');
    expect(phoneInput.value).toBe('');
    expect(nameInput.readOnly).toBe(false);
    expect(phoneInput.readOnly).toBe(false);

    fireEvent.change(nameInput, { target: { value: 'Trần Thị Bình' } });
    fireEvent.change(phoneInput, { target: { value: '0912345678' } });
    fireEvent.change(screen.getByLabelText(/Biển số \/ Dòng xe/i), {
      target: { value: 'Vios 51H-999.88' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt phụ tùng/i }));

    await waitFor(() => {
      expect(screen.getByText('Yêu cầu đã được tiếp nhận!')).toBeDefined();
    });
    expect(screen.getByText('0912345678')).toBeDefined();

    // Reopen modal for another part: defaults back to account, and saved contact appears as selectable chip
    const anotherPart = { ...mockPart, partId: 'part-002', partNumber: 'PT-000002' };
    rerender(<PartOrderModal part={anotherPart} initialOrderType="pickup" onClose={vi.fn()} />);

    expect((screen.getByLabelText(/Họ và tên của bạn/i) as HTMLInputElement).value).toBe(
      'Nguyễn Văn An',
    );
    const savedChip = screen.getByRole('button', { name: /^Trần Thị Bình/i });
    fireEvent.click(savedChip);
    expect((screen.getByLabelText(/Họ và tên của bạn/i) as HTMLInputElement).value).toBe(
      'Trần Thị Bình',
    );
    expect((screen.getByLabelText(/Số điện thoại/i) as HTMLInputElement).value).toBe('0912345678');

    fireEvent.click(screen.getByRole('button', { name: /Mặc định: Nguyễn Văn An/i }));
    expect((screen.getByLabelText(/Họ và tên của bạn/i) as HTMLInputElement).value).toBe(
      'Nguyễn Văn An',
    );
    expect((screen.getByLabelText(/Số điện thoại/i) as HTMLInputElement).value).toBe('0908111222');
  });
});
