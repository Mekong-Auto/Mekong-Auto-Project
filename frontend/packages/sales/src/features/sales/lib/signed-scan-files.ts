export const SIGNED_SCAN_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
const MAX_BYTES = 10 * 1024 * 1024;
const SIZE_ERROR = 'Dung lượng bản scan vượt quá 10 MB.';
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const MARGIN = 24;
const MAX_IMAGE_EDGE = 2000;

export function signedScanSelectionError(files: readonly File[]): string | undefined {
  if (files.some((file) => !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type))) {
    return 'Chỉ nhận file PDF, JPG hoặc PNG.';
  }
  if (files.length > 1 && files.some((file) => file.type === 'application/pdf')) {
    return 'Chỉ chọn một file PDF hoặc nhiều ảnh JPG/PNG. Không chọn PDF cùng các file khác.';
  }
  if (files.some((file) => file.size === 0)) return 'File bản scan đang trống.';
  if (files.length === 1 && files[0].size > MAX_BYTES) return SIZE_ERROR;
}

async function scanPageImage(file: File) {
  const canvas = document.createElement('canvas');
  try {
    const image = await createImageBitmap(file);
    try {
      const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error();
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
    } finally {
      image.close();
    }
    const jpeg = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error()), 'image/jpeg', 0.88);
    });
    return { jpeg, width: canvas.width, height: canvas.height };
  } catch {
    throw new Error(`Không thể đọc ảnh “${file.name}”. Hãy chọn ảnh JPG hoặc PNG hợp lệ.`);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function prepareSignedScan(files: readonly File[]): Promise<File> {
  if (!files.length) throw new Error('Vui lòng chọn bản scan đã ký.');
  const validationError = signedScanSelectionError(files);
  if (validationError) throw new Error(validationError);
  if (files.length === 1) return files[0];

  const chunks: BlobPart[] = [];
  const offsets = [0];
  let length = 0;
  const textEncoder = new TextEncoder();
  function append(...parts: (string | Blob)[]) {
    for (const part of parts) {
      const bytes = typeof part === 'string' ? textEncoder.encode(part) : part;
      chunks.push(bytes);
      length += bytes instanceof Blob ? bytes.size : bytes.byteLength;
    }
    if (length > MAX_BYTES) throw new Error('PDF sau khi gộp vượt quá 10 MB. Hãy chọn ảnh có dung lượng nhỏ hơn.');
  }
  function object(id: number, ...parts: (string | Blob)[]) {
    offsets[id] = length;
    append(`${id} 0 obj\n`, ...parts, '\nendobj\n');
  }

  append('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  const pageIds = files.map((_, index) => 3 + index * 3);
  object(2, `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${files.length} >>`);

  for (const [index, file] of files.entries()) {
    const { jpeg, width, height } = await scanPageImage(file);
    const pageId = pageIds[index];
    const drawingId = pageId + 1;
    const imageId = pageId + 2;
    const scale = Math.min((A4_WIDTH - 2 * MARGIN) / width, (A4_HEIGHT - 2 * MARGIN) / height);
    const drawnWidth = width * scale;
    const drawnHeight = height * scale;
    const transform = [drawnWidth, drawnHeight, (A4_WIDTH - drawnWidth) / 2, (A4_HEIGHT - drawnHeight) / 2]
      .map((value) => value.toFixed(2));
    const drawing = `q\n${transform[0]} 0 0 ${transform[1]} ${transform[2]} ${transform[3]} cm\n/Scan Do\nQ\n`;
    object(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH} ${A4_HEIGHT}] `
      + `/Resources << /XObject << /Scan ${imageId} 0 R >> >> /Contents ${drawingId} 0 R >>`);
    object(drawingId, `<< /Length ${drawing.length} >>\nstream\n${drawing}endstream`);
    object(imageId, `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} `
      + `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.size} >>\nstream\n`,
    jpeg, '\nendstream');
  }

  const xrefOffset = length;
  const xref = offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${xref}`,
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
  return new File(chunks, 'ban-scan-da-ky.pdf', { type: 'application/pdf' });
}
