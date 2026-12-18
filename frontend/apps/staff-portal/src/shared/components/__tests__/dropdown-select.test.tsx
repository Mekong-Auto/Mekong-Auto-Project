/**
 * @vitest-environment jsdom
 */
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DropdownSelect } from '../dropdown-select';

function Harness({ disabledOption = false }: { disabledOption?: boolean }) {
  const [value, setValue] = useState('b');
  const onChange = vi.fn((event: { target: { value: string } }) => setValue(event.target.value));
  return (
    <div>
      <DropdownSelect aria-label="Chọn trạng thái" value={value} onChange={onChange}>
        <option value="a">Alpha</option>
        <option value="b">Beta</option>
        <option value="c" disabled={disabledOption}>
          Gamma
        </option>
      </DropdownSelect>
      <output data-testid="value">{value}</output>
    </div>
  );
}

afterEach(cleanup);

describe('DropdownSelect', () => {
  it('mở popup tùy chỉnh, chọn option và đóng lại', () => {
    render(<Harness disabledOption />);
    const trigger = screen.getByLabelText('Chọn trạng thái');
    expect(trigger.textContent).toContain('Beta');

    fireEvent.click(trigger);
    expect(screen.getByRole('listbox', { name: 'Chọn trạng thái' })).toBeTruthy();
    expect(screen.getByRole('option', { name: /Gamma/ })).toHaveProperty('disabled', true);

    fireEvent.click(screen.getByRole('option', { name: /Alpha/ }));
    expect(screen.getByTestId('value').textContent).toBe('a');
    expect(trigger.textContent).toContain('Alpha');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('hỗ trợ bàn phím ArrowDown/Enter và Escape', () => {
    render(<Harness />);
    const trigger = screen.getByLabelText('Chọn trạng thái');
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeTruthy();

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(screen.getByTestId('value').textContent).toBe('c');

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('danh sách dài có ô tìm kiếm không dấu', () => {
    function LongHarness() {
      const [value, setValue] = useState('1');
      return (
        <DropdownSelect aria-label="Dòng xe" value={value} onChange={(event) => setValue(event.target.value)}>
          {Array.from({ length: 12 }, (_, index) => (
            <option key={index + 1} value={index + 1}>
              {index === 8 ? 'CX-5 Cao Cấp' : `Model ${index + 1}`}
            </option>
          ))}
        </DropdownSelect>
      );
    }
    render(<LongHarness />);
    fireEvent.click(screen.getByLabelText('Dòng xe'));
    const search = screen.getByPlaceholderText('Tìm kiếm…');
    fireEvent.change(search, { target: { value: 'cao cap' } });
    expect(screen.queryByRole('option', { name: /Model 1$/ })).toBeNull();
    expect(screen.getByRole('option', { name: /CX-5 Cao Cấp/ })).toBeTruthy();
  });
});
