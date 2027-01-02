import { useEffect, useState } from 'react';

function ScanThumbnail({ file }: { file: File }) {
  const [preview, setPreview] = useState<{ file: File; url: string }>();
  useEffect(() => {
    if (!['image/jpeg', 'image/png'].includes(file.type) || typeof URL.createObjectURL !== 'function') return;
    const nextUrl = URL.createObjectURL(file);
    setPreview({ file, url: nextUrl });
    return () => URL.revokeObjectURL(nextUrl);
  }, [file]);
  return preview?.file === file ? (
    <img alt="" src={preview.url} loading="lazy" className="mt-1 h-16 w-12 rounded border border-line object-contain" />
  ) : null;
}

export function SignedScanSelection({ files }: { files: readonly File[] }) {
  if (!files.length) return null;
  return (
    <div className="space-y-1 text-xs text-muted">
      {files.length > 1 && <p>Các ảnh hợp lệ sẽ được gộp thành PDF A4 theo thứ tự bên dưới.</p>}
      <ol aria-label="Các trang scan đã chọn" className="max-h-56 list-decimal space-y-2 overflow-y-auto pl-5">
        {files.map((file, index) => (
          <li key={`${index}-${file.name}`} className="break-all">
            {file.name}
            <ScanThumbnail file={file} />
          </li>
        ))}
      </ol>
    </div>
  );
}
