/**
 * @vitest-environment jsdom
 */
import React, { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PaginationBar, useClientPagination } from '../pagination';

function Harness({ initialCount = 45 }: { initialCount?: number }) {
  const [count, setCount] = useState(initialCount);
  const [resetKey, setResetKey] = useState('all');
  const items = Array.from({ length: count }, (_, index) => ({ id: index + 1 }));
  const pagination = useClientPagination(items, { resetKey });

  return (
    <div>
      <button type="button" onClick={() => setCount(25)}>
        Giảm còn 25
      </button>
      <button type="button" onClick={() => setResetKey(`filter-${Date.now()}`)}>
        Đổi bộ lọc
      </button>
      <ul>
        {pagination.pageItems.map((item) => (
          <li key={item.id}>Dòng {item.id}</li>
        ))}
      </ul>
      <PaginationBar
        page={pagination.page}
        pageSize={pagination.pageSize}
        total={pagination.total}
        startIndex={pagination.startIndex}
        endIndex={pagination.endIndex}
        onPageChange={pagination.setPage}
        onPageSizeChange={pagination.setPageSize}
        itemLabel="mục"
      />
    </div>
  );
}

afterEach(cleanup);

describe('PaginationBar / useClientPagination', () => {
  it('chia trang 20 dòng, chuyển Trước/Sau và vô hiệu hóa ở biên', () => {
    render(<Harness />);
    expect(screen.getByText('Hiển thị 1–20 / 45 mục')).toBeTruthy();
    expect(screen.getByText('Trang 1/3')).toBeTruthy();
    expect(screen.getByText('Dòng 1')).toBeTruthy();
    expect(screen.queryByText('Dòng 21')).toBeNull();
    expect(screen.getByRole('button', { name: /Đầu/ })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: /Trước/ })).toHaveProperty('disabled', true);

    fireEvent.click(screen.getByRole('button', { name: /Sau/ }));
    expect(screen.getByText('Hiển thị 21–40 / 45 mục')).toBeTruthy();
    expect(screen.getByText('Trang 2/3')).toBeTruthy();
    expect(screen.getByText('Dòng 21')).toBeTruthy();
    expect(screen.queryByText('Dòng 1')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Sau/ }));
    expect(screen.getByText('Hiển thị 41–45 / 45 mục')).toBeTruthy();
    expect(screen.getByText('Trang 3/3')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Sau/ })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: /Cuối/ })).toHaveProperty('disabled', true);

    fireEvent.click(screen.getByRole('button', { name: /Đầu/ }));
    expect(screen.getByText('Trang 1/3')).toBeTruthy();
    expect(screen.getByText('Hiển thị 1–20 / 45 mục')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Cuối/ }));
    expect(screen.getByText('Trang 3/3')).toBeTruthy();
    expect(screen.getByText('Hiển thị 41–45 / 45 mục')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Trước/ }));
    expect(screen.getByText('Trang 2/3')).toBeTruthy();
  });

  it('đổi số dòng mỗi trang thì về trang 1', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: /Sau/ }));
    expect(screen.getByText('Trang 2/3')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Số dòng mỗi trang'));
    fireEvent.click(screen.getByRole('option', { name: '50' }));

    expect(screen.getByText('Trang 1/1')).toBeTruthy();
    expect(screen.getByText('Hiển thị 1–45 / 45 mục')).toBeTruthy();
    expect(screen.getByText('Dòng 45')).toBeTruthy();
  });

  it('đổi bộ lọc reset về trang 1 và clamp khi dữ liệu co lại', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: /Sau/ }));
    fireEvent.click(screen.getByRole('button', { name: /Sau/ }));
    expect(screen.getByText('Trang 3/3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Đổi bộ lọc' }));
    expect(screen.getByText('Trang 1/3')).toBeTruthy();
    expect(screen.getByText('Hiển thị 1–20 / 45 mục')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Giảm còn 25' }));
    expect(screen.getByText('Hiển thị 1–20 / 25 mục')).toBeTruthy();
    expect(screen.getByText('Trang 1/2')).toBeTruthy();
  });
});
