/** @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { prepareSignedScan, signedScanSelectionError } from './signed-scan-files';

function mockCanvas(blobs: Blob[]) {
  const close = vi.fn();
  const decode = vi.fn().mockResolvedValue({ width: 1200, height: 1800, close });
  vi.stubGlobal('createImageBitmap', decode);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    fillRect: vi.fn(), drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(blobs.shift() ?? null));
  return { decode, close };
}

function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

const first = new File(['image one'], 'trang-1.jpg', { type: 'image/jpeg' });
const second = new File(['image two'], 'trang-2.png', { type: 'image/png' });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('giữ nguyên file đơn và từ chối trộn PDF với ảnh trước khi tạo PDF', async () => {
  const pdf = new File(['%PDF'], 'hop-dong.pdf', { type: 'application/pdf' });
  await expect(prepareSignedScan([pdf])).resolves.toBe(pdf);
  await expect(prepareSignedScan([first])).resolves.toBe(first);
  expect(signedScanSelectionError([pdf, second])).toMatch(/Không chọn PDF cùng các file khác/);
});

it('dựng một PDF A4 với trang theo thứ tự chọn và bảng offset hợp lệ', async () => {
  const { decode, close } = mockCanvas([new Blob(['jpeg-one']), new Blob(['jpeg-two'])]);
  const pdf = await prepareSignedScan([first, second]);
  const content = await readText(pdf);
  expect(pdf.type).toBe('application/pdf');
  expect(decode.mock.calls.map(([file]) => file)).toEqual([first, second]);
  expect(close).toHaveBeenCalledTimes(2);
  expect(content).toContain('/Count 2');
  expect(content.match(/\/MediaBox \[0 0 595\.28 841\.89\]/g)).toHaveLength(2);
  expect(content.indexOf('jpeg-one')).toBeLessThan(content.indexOf('jpeg-two'));
  const offset = Number(/startxref\n(\d+)/.exec(content)?.[1]);
  expect(content.slice(offset)).toMatch(/^xref\n0 9\n/);
  const entries = [...content.slice(offset).matchAll(/^(\d{10}) 00000 n /gm)];
  expect(entries).toHaveLength(8);
  entries.forEach((entry, index) => expect(content.slice(Number(entry[1]))).toMatch(new RegExp(`^${index + 1} 0 obj`)));
});

it('chặn PDF gộp vượt 10 MB', async () => {
  mockCanvas([new Blob([new Uint8Array(10 * 1024 * 1024)])]);
  await expect(prepareSignedScan([first, second])).rejects.toThrow(/PDF sau khi gộp vượt quá 10 MB/);
});
