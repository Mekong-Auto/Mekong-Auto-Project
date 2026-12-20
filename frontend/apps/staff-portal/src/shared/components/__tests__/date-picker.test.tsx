/**
 * @vitest-environment jsdom
 */
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DatePicker } from '../date-picker';

function DateHarness({
  initial = '',
  mode = 'date',
  min,
  max,
}: {
  initial?: string;
  mode?: 'date' | 'datetime';
  min?: string;
  max?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <div>
      <DatePicker mode={mode} value={value} onChange={setValue} min={min} max={max} ariaLabel="Chọn ngày test" />
      <button type="button" onClick={() => setValue('')}>
        reset
      </button>
      <output data-testid="value">{value}</output>
    </div>
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 15, 10, 30, 0));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('DatePicker', () => {
  it('chọn ngày từ lịch, hiển thị dd/mm/yyyy và xoá nhanh', () => {
    render(<DateHarness />);

    fireEvent.click(screen.getByLabelText('Chọn ngày test'));
    expect(screen.getByRole('dialog', { name: 'Chọn ngày' })).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Tháng'));
    fireEvent.click(screen.getByRole('option', { name: 'Tháng 12' }));
    fireEvent.click(screen.getByLabelText('Năm'));
    fireEvent.click(screen.getByRole('option', { name: '2026' }));
    fireEvent.click(screen.getByRole('button', { name: /01\/12\/2026/ }));

    expect(screen.getByTestId('value').textContent).toBe('2026-12-01');
    expect(screen.getByLabelText('Chọn ngày test').textContent).toContain('01/12/2026');
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByLabelText('Xoá ngày đã chọn'));
    expect(screen.getByTestId('value').textContent).toBe('');
  });

  it('vô hiệu ngày trước min và không vượt max', () => {
    render(<DateHarness min="2026-12-15" max="2026-12-20" />);
    fireEvent.click(screen.getByLabelText('Chọn ngày test'));

    expect(screen.getByRole('button', { name: /14\/12\/2026/ })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: /15\/12\/2026/ })).toHaveProperty('disabled', false);
    expect(screen.getByRole('button', { name: /20\/12\/2026/ })).toHaveProperty('disabled', false);
    expect(screen.getByRole('button', { name: /21\/12\/2026/ })).toHaveProperty('disabled', true);
  });

  it('chọn ngày giờ, giữ ngày khi đổi giờ/phút và đóng bằng Xong', () => {
    render(<DateHarness mode="datetime" min="2026-12-15T09:00" />);
    const trigger = screen.getByLabelText('Chọn ngày test');
    fireEvent.click(trigger);

    fireEvent.click(screen.getByRole('button', { name: /16\/12\/2026/ }));
    expect(screen.getByTestId('value').textContent).toBe('2026-12-16T09:00');

    fireEvent.click(screen.getByLabelText('Giờ'));
    fireEvent.click(screen.getByRole('option', { name: '14' }));
    fireEvent.click(screen.getByLabelText('Phút'));
    fireEvent.click(screen.getByRole('option', { name: '45' }));
    expect(screen.getByTestId('value').textContent).toBe('2026-12-16T14:45');
    expect(trigger.textContent).toContain('16/12/2026 · 14:45');

    fireEvent.click(screen.getByRole('button', { name: 'Xong' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ngày hôm nay bị chặn giờ trước min', () => {
    render(<DateHarness mode="datetime" min="2026-12-15T11:00" />);
    fireEvent.click(screen.getByLabelText('Chọn ngày test'));
    fireEvent.click(screen.getByRole('button', { name: /15\/12\/2026/ }));

    expect(screen.getByTestId('value').textContent).toBe('2026-12-15T11:00');
    fireEvent.click(screen.getByLabelText('Giờ'));
    expect(screen.getByRole('option', { name: '10' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('option', { name: '11' })).toHaveProperty('disabled', false);
  });
});
