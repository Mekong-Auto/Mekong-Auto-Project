import { useRef, useState, type FormEvent } from 'react';
import { Button, Field, Input, Modal, Select, Textarea, formatDateTime } from '@mekong/ui';
import { useRecordVehiclePdi, useVehiclePdiHistory, useVehicleVinDetail } from '../hooks/use-vehicle-inventory';
import { describeVehicleError } from '../services/vehicle-inventory';
import type { PdiResult } from '../types';
import { PdiBadge } from './PdiBadge';

type CheckResult = 'PASS' | 'FAIL' | '';
type Checklist = {
  tirePressureOk: CheckResult;
  exteriorInteriorOk: CheckResult;
  fluidLevelsOk: CheckResult;
};

const checkItems: { key: keyof Checklist; label: string }[] = [
  { key: 'exteriorInteriorOk', label: 'Ngoại thất và nội thất' },
  { key: 'tirePressureOk', label: 'Áp suất lốp' },
  { key: 'fluidLevelsOk', label: 'Mức dung dịch' },
];

const emptyChecklist: Checklist = {
  tirePressureOk: '', exteriorInteriorOk: '', fluidLevelsOk: '',
};

export function VehiclePdiDialog({ vin, canRecord, onClose }: {
  vin: string;
  canRecord: boolean;
  onClose: () => void;
}) {
  const query = useVehiclePdiHistory(vin, true);
  const [showDetail, setShowDetail] = useState(false);
  const detail = useVehicleVinDetail(vin, showDetail);
  const mutation = useRecordVehiclePdi(vin);
  const submitting = useRef(false);
  const [showForm, setShowForm] = useState(canRecord);
  const [checks, setChecks] = useState(emptyChecklist);
  const [result, setResult] = useState<PdiResult | ''>('');
  const [voltage, setVoltage] = useState('');
  const [notes, setNotes] = useState('');
  const history = query.isSuccess ? query.data : undefined;
  const displayForm = Boolean(history && history.inventoryStatus !== 'DELIVERED' && canRecord && showForm);

  function openForm() {
    mutation.reset();
    setChecks(emptyChecklist);
    setResult('');
    setVoltage('');
    setNotes('');
    setShowForm(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!displayForm || !result || checkItems.some(({ key }) => !checks[key]) || submitting.current) return;

    const batteryVoltage = voltage === '' ? undefined : Number(voltage);
    submitting.current = true;
    try {
      await mutation.mutateAsync({
        result,
        tirePressureOk: checks.tirePressureOk === 'PASS',
        exteriorInteriorOk: checks.exteriorInteriorOk === 'PASS',
        fluidLevelsOk: checks.fluidLevelsOk === 'PASS',
        ...(batteryVoltage === undefined ? {} : { batteryVoltage }),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      setShowForm(false);
    } catch {
      // React Query keeps the form values and exposes the API error.
    } finally {
      submitting.current = false;
    }
  }

  return (
    <Modal
      open
      title="Kiểm tra PDI"
      width="lg"
      onClose={() => { if (!submitting.current) onClose(); }}
    >
      <div className="space-y-4">
        <p className="font-mono text-sm font-bold text-ink">{vin}</p>
        <Button type="button" size="sm" variant="outline" onClick={() => setShowDetail((open) => !open)}>
          {showDetail ? 'Ẩn chi tiết VIN' : 'Chi tiết VIN'}
        </Button>
        {showDetail && (
          detail.isPending ? <p role="status">Đang tải chi tiết VIN…</p>
            : detail.isError ? <p role="alert">{describeVehicleError(detail.error, 'Không tải được chi tiết VIN.')}</p>
              : detail.data ? <p className="rounded-lg bg-mist px-3 py-2 text-xs">
                Số máy: <span className="font-mono">{detail.data.engineNumber || '—'}</span>
                {' · '}Vị trí: {detail.data.location || '—'}
                {' · '}Ngày về: {detail.data.arrivalDate || detail.data.expectedArrivalDate || '—'}
              </p> : null
        )}
        {query.isPending && <p role="status">Đang tải lịch sử PDI…</p>}
        {query.isError && (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-red-700">
            <span>{describeVehicleError(query.error, 'Không tải được lịch sử PDI.')}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void query.refetch()}>Thử lại</Button>
          </div>
        )}
        {history && (
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-ink">Lịch sử PDI</h3>
            <p className="flex flex-wrap items-center gap-2 text-sm">
              Kết quả hiện tại <PdiBadge status={history.currentPdiStatus} />
              {history.pdiCheckedAt && <span>{formatDateTime(history.pdiCheckedAt)}</span>}
            </p>
            {history.history.length === 0 ? <p className="text-sm text-muted">Chưa có lần kiểm tra PDI.</p> : (
              <ol className="max-h-60 divide-y divide-line overflow-y-auto rounded-xl border border-line px-3">
                {history.history.map((inspection) => (
                  <li key={inspection.pdiId} className="space-y-1 py-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{formatDateTime(inspection.inspectedAt)}</span>
                      <PdiBadge status={inspection.result} />
                      {inspection.batteryVoltage != null && <span>{inspection.batteryVoltage} V</span>}
                    </div>
                    <p className="text-xs text-muted">
                      {checkItems.map(({ key, label }) => `${label}: ${inspection[key] ? 'Đạt' : 'Không đạt'}`).join(' · ')}
                    </p>
                    {inspection.notes && <p className="whitespace-pre-wrap">{inspection.notes}</p>}
                  </li>
                ))}
              </ol>
            )}
            {canRecord && history.inventoryStatus === 'DELIVERED' && (
              <p className="text-sm text-muted">Xe đã bàn giao. Bạn có thể xem các kết quả đã lưu.</p>
            )}
          </section>
        )}
        {mutation.isSuccess && (
          <p role="status" className="text-sm text-emerald-800">
            {mutation.data.appliedToInventory
              ? 'Đã ghi nhận kết quả PDI.'
              : 'Đã lưu kết quả vào lịch sử. Lần kiểm tra mới hơn vẫn là kết quả hiện tại.'}
          </p>
        )}
        {mutation.isError && (
          <div role="alert" className="space-y-2 text-sm text-red-700">
            <p>{describeVehicleError(mutation.error, 'Không ghi được kết quả PDI.')}</p>
            <Button type="button" variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
              Kiểm tra lại lịch sử PDI
            </Button>
          </div>
        )}
        {history && canRecord && history.inventoryStatus !== 'DELIVERED' && !showForm && (
          <Button type="button" variant="outline" onClick={openForm}>Ghi PDI mới</Button>
        )}
        {displayForm && (
          <form onSubmit={submit} className="border-t border-line pt-4">
            <fieldset disabled={mutation.isPending} className="space-y-3">
              <legend className="text-sm font-bold text-ink">Ghi kết quả PDI</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {checkItems.map(({ key, label }) => (
                  <Field key={key} label={label}>
                    <Select value={checks[key]} required onChange={(event) => setChecks({
                      ...checks, [key]: event.target.value as CheckResult,
                    })}>
                      <option value="">Chọn kết quả</option>
                      <option value="PASS">Đạt</option>
                      <option value="FAIL">Không đạt</option>
                    </Select>
                  </Field>
                ))}
                <Field label="Kết quả chung">
                  <Select value={result} required onChange={(event) => setResult(event.target.value as PdiResult | '')}>
                    <option value="">Chọn kết quả</option>
                    <option value="PASSED">Đạt PDI</option>
                    <option value="FAILED">Không đạt PDI</option>
                  </Select>
                </Field>
              </div>
              <Field label="Điện áp ắc quy (V)">
                <Input type="number" min={0} max={99.99} step={0.01} value={voltage}
                  onChange={(event) => setVoltage(event.target.value)} />
              </Field>
              <Field label="Ghi chú PDI">
                <Textarea value={notes} maxLength={1000} onChange={(event) => setNotes(event.target.value)} />
              </Field>
              <Button type="submit" disabled={!result || checkItems.some(({ key }) => !checks[key])}>
                {mutation.isPending ? 'Đang lưu PDI…' : 'Lưu kết quả PDI'}
              </Button>
            </fieldset>
          </form>
        )}
      </div>
    </Modal>
  );
}
