/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import type { PartSummaryDTO } from '@mekong/types';
import { PartOrderModal } from '../PartOrderModal';
import { isValidVietnameseMobilePhone } from '../../lib/part-order-validation';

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

describe('PartOrderModal & Vietnamese phone validation', () => {
  afterEach(() => {
    cleanup();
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

  it('submits successfully when all fields and 10-digit Vietnamese phone are valid', () => {
    render(<PartOrderModal part={mockPart} initialOrderType="service" onClose={vi.fn()} />);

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

    expect(screen.getByText('Yêu cầu đã được tiếp nhận!')).toBeDefined();
    expect(screen.getByText('0912345678')).toBeDefined();
  });
});
