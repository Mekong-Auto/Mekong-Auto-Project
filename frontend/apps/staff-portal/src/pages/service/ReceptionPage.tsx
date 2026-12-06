import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, ScanLine, Sparkles } from 'lucide-react';
import { vehicles } from '../../data/mock';
import { Badge, Button, Card, CardHead, Field, Input, PageHeader, Select, Textarea, buttonClass } from '@mekong/ui';
import { formatVND } from '@mekong/ui';
import { cn } from '@mekong/ui';

const CHECKLIST = ['Ngoại thất & thân vỏ', 'Nội thất & ghế', 'Lốp và mâm', 'Mức nhiên liệu', 'Giấy tờ xe & GPLX'];

export function ReceptionPage() {
  const [vin, setVin] = useState('');
  const [checked, setChecked] = useState<string[]>(['Giấy tờ xe & GPLX']);
  const [form, setForm] = useState({ customer: '', phone: '', km: '', service: 'Bảo dưỡng định kỳ', note: '' });
  const [created, setCreated] = useState<string | null>(null);

  const vehicle = vehicles.find((item) => item.vin.toUpperCase() === vin.trim().toUpperCase());

  const toggle = (item: string) =>
    setChecked((current) => (current.includes(item) ? current.filter((entry) => entry !== item) : [...current, item]));

  const createJob = () => {
    if (!vin || !form.customer) return;
    setCreated(`JC-${2600 + Math.floor(Math.random() * 99)}`);
  };

  if (created) {
    return (
      <Card>
        <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={24} />
          </span>
          <p className="text-[18px] font-extrabold text-ink">Đã tạo lệnh sửa chữa {created}</p>
          <p className="max-w-sm text-[12px] text-muted">
            Xe đã được tiếp nhận, chuyển sang bộ phận điều phối để phân công khoang và kỹ thuật viên.
          </p>
          <div className="mt-2 flex gap-2">
            <Link to="/staff/service/kanban" className={buttonClass('primary')}>
              Mở Kanban
            </Link>
            <Button variant="outline" onClick={() => setCreated(null)}>
              Tiếp nhận xe khác
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ"
        title="Tiếp nhận xe"
        sub="Quét VIN để nạp lý lịch xe, ghi nhận hiện trạng và tạo Job Card."
        actions={<Badge tone="brand" className="px-3 py-1.5 text-[11px]">Bước 1/3</Badge>}
      />

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHead title="Thông tin tiếp nhận" sub="Các trường có dấu * là bắt buộc" />
          <div className="flex flex-col gap-4 p-4">
            <div className="rounded-xl border border-dashed border-ink/20 bg-mist/50 p-3">
              <Field label="Số VIN / Biển số" required>
                <div className="flex gap-2">
                  <Input
                    value={vin}
                    onChange={(event) => setVin(event.target.value.toUpperCase())}
                    placeholder="MR0KB3CD5…"
                    className="font-mono"
                  />
                  <Button variant="outline" onClick={() => setVin(vehicles[0].vin)}>
                    <ScanLine size={15} /> Quét
                  </Button>
                </div>
              </Field>
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
                <Sparkles size={12} /> Mẹo: bấm “Quét” để mô phỏng đầu đọc VIN tại quầy.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Khách hàng" required>
                <Input value={form.customer} onChange={(event) => setForm({ ...form, customer: event.target.value })} placeholder="Nguyễn Văn A" />
              </Field>
              <Field label="Số điện thoại" required>
                <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="0909 123 456" />
              </Field>
              <Field label="Số km hiện tại">
                <Input value={form.km} onChange={(event) => setForm({ ...form, km: event.target.value })} placeholder="45.000" inputMode="numeric" />
              </Field>
              <Field label="Loại dịch vụ">
                <Select value={form.service} onChange={(event) => setForm({ ...form, service: event.target.value })}>
                  {['Bảo dưỡng định kỳ', 'Sửa chữa chung', 'Bảo hành hãng', 'Triệu hồi'].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </Select>
              </Field>
            </div>

            <Field label="Ghi chú hiện trạng">
              <Textarea
                value={form.note}
                onChange={(event) => setForm({ ...form, note: event.target.value })}
                placeholder="Ví dụ: xước cản trước bên trái, lốp sau mòn 60%…"
              />
            </Field>

            <div>
              <p className="mb-2 text-[11.5px] font-bold text-ink">Checklist hiện trạng</p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {CHECKLIST.map((item) => {
                  const active = checked.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggle(item)}
                      className={cn(
                        'flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11.5px] font-semibold transition-colors',
                        active ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-line bg-white text-muted hover:border-ink/20',
                      )}
                    >
                      <span
                        className={cn(
                          'grid size-4 place-items-center rounded border text-[9px]',
                          active ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-line',
                        )}
                      >
                        {active ? '✓' : ''}
                      </span>
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11.5px] font-bold text-ink">Ảnh hiện trạng</p>
              <div className="grid grid-cols-3 gap-2">
                {[0, 1, 2].map((index) => (
                  <button
                    key={index}
                    type="button"
                    className="flex h-20 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line bg-mist/40 text-muted transition-colors hover:border-ink/25 hover:text-ink"
                  >
                    <Camera size={16} />
                    <span className="text-[10px] font-semibold">Thêm ảnh {index + 1}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHead title="Xe tra cứu" sub={vehicle ? 'Khớp dữ liệu kho xe' : 'Chưa có VIN'} />
            {vehicle ? (
              <div className="flex flex-col gap-2 px-4 py-3 text-[11.5px]">
                <div className="rounded-xl bg-mist p-3">
                  <p className="font-mono text-[10.5px] text-muted">{vehicle.vin}</p>
                  <p className="mt-0.5 text-[14px] font-extrabold text-ink">
                    {vehicle.model} · {vehicle.version}
                  </p>
                  <p className="text-[11px] text-muted">
                    {vehicle.color} · {vehicle.location}
                  </p>
                </div>
                {[
                  ['Giá niêm yết', formatVND(vehicle.price)],
                  ['Tình trạng', vehicle.status],
                  ['Năm sản xuất', String(vehicle.year)],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between">
                    <span className="text-muted">{label}</span>
                    <span className="font-bold text-ink">{value}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="px-4 py-8 text-center text-[11.5px] text-muted">
                Nhập hoặc quét VIN để xem thông tin xe và lịch sử bảo dưỡng.
              </p>
            )}
          </Card>

          <Card>
            <CardHead title="Xác nhận" sub="Kiểm tra trước khi tạo lệnh" />
            <div className="flex flex-col gap-2 px-4 py-3 text-[11.5px]">
              <div className="flex justify-between">
                <span className="text-muted">Checklist</span>
                <span className="font-bold text-ink">
                  {checked.length}/{CHECKLIST.length}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Ảnh hiện trạng</span>
                <span className="font-bold text-amber-700">0/3</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Tạm tính</span>
                <span className="font-bold text-ink">{formatVND(850000)}</span>
              </div>
            </div>
            <div className="border-t border-line p-3">
              <Button className="w-full" onClick={createJob} disabled={!vin || !form.customer}>
                <CheckCircle2 size={15} /> Tạo Job Card
              </Button>
              <p className="mt-2 text-center text-[10.5px] text-muted">Có thể bổ sung hạng mục sau khi khách duyệt.</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
