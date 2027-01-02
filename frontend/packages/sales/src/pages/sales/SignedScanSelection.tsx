export function SignedScanSelection({ files }: { files: readonly File[] }) {
  if (!files.length) return null;
  return (
    <div className="space-y-1 text-xs text-muted">
      {files.length > 1 && <p>Các ảnh hợp lệ sẽ được gộp thành PDF A4 theo thứ tự bên dưới.</p>}
      <ol aria-label="Các trang scan đã chọn" className="list-decimal space-y-1 pl-5">
        {files.map((file, index) => (
          <li key={`${index}-${file.name}`} className="break-all">{file.name}</li>
        ))}
      </ol>
    </div>
  );
}
