import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, Modal } from '@mekong/ui';
import { Download, Eye } from 'lucide-react';

export function SignedScanActions({ loadScan, fileName, downloadLabel, describeError, disabled }: {
  loadScan: () => Promise<Blob>;
  fileName: string;
  downloadLabel: string;
  describeError: (error: unknown) => string;
  disabled?: boolean;
}) {
  const [preview, setPreview] = useState<{ url: string; pdf: boolean }>();
  const scan = useMutation({ mutationFn: loadScan });
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  function openScan(view: boolean) {
    scan.mutate(undefined, {
      onSuccess: (file) => {
        const type = file.type.split(';')[0].trim();
        const url = URL.createObjectURL(file);
        if (view) {
          setPreview({ url, pdf: type === 'application/pdf' });
          return;
        }
        const extension = type === 'application/pdf' ? 'pdf' : type === 'image/jpeg' ? 'jpg' : 'png';
        const link = document.createElement('a');
        link.href = url;
        link.download = `${fileName.replace(/[^A-Za-z0-9._-]/g, '_')}.${extension}`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
    });
  }

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={disabled || scan.isPending}
          onClick={() => openScan(true)}>
          <Eye size={13} /> Xem bản scan
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={disabled || scan.isPending}
          onClick={() => openScan(false)}>
          <Download size={13} /> {downloadLabel}
        </Button>
      </div>
      {scan.isPending && <p role="status" className="text-xs text-muted">Đang tải bản scan…</p>}
      {scan.isError && <p role="alert" className="text-xs text-red-800">{describeError(scan.error)}</p>}
      {preview && (
        <Modal open onClose={() => setPreview(undefined)} title="Xem bản scan" width="lg">
          {preview.pdf ? (
            <iframe title="Bản scan PDF" src={preview.url} className="h-[65dvh] w-full rounded-lg border border-line" />
          ) : (
            <img alt="Bản scan đã ký" src={preview.url} className="mx-auto max-h-[65dvh] max-w-full object-contain" />
          )}
        </Modal>
      )}
    </div>
  );
}
