import { useMemo, useState } from 'react';
import { CarFront, CheckCircle2, Megaphone, PackageCheck, Plus, Send } from 'lucide-react';
import { recallCampaigns as seedCampaigns, recallVins as seedVins } from '../../data/mock';
import type { RecallCampaign, RecallRemedy, RecallVin } from '../../data/types';
import {
  Badge,
  Button,
  Card,
  CardHead,
  DataTable,
  Field,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  Segmented,
  Select,
  Textarea,
} from '@mekong/ui';
import { formatDate, formatDateTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { cn } from '@mekong/ui';

type VinFilter = 'ALL' | 'INVITED' | 'NOT_INVITED' | 'DONE';

const REMEDY_LABEL: Record<RecallRemedy, string> = {
  REPLACE_ALL: 'Thay toàn bộ',
  INSPECT_AND_REPLACE: 'Kiểm tra & thay thế',
  SOFTWARE_UPDATE: 'Cập nhật phần mềm',
  INSPECT_ONLY: 'Chỉ kiểm tra',
};

const EMPTY_FORM = {
  code: '',
  title: '',
  taskName: '',
  remedy: 'REPLACE_ALL' as RecallRemedy,
  partCode: '',
  vins: '',
};

export function RecallCampaignsPage() {
  const [campaigns, setCampaigns] = useState<RecallCampaign[]>(seedCampaigns);
  const [vins, setVins] = useState<RecallVin[]>(seedVins);
  const [selectedId, setSelectedId] = useState<string>(seedCampaigns[0]?.id ?? '');
  const [filter, setFilter] = useState<VinFilter>('ALL');
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [flash, setFlash] = useState<string | null>(null);

  const selected = campaigns.find((campaign) => campaign.id === selectedId) ?? campaigns[0];
  const campaignVins = vins.filter((row) => row.campaignId === selected?.id);

  const visibleVins = useMemo(
    () =>
      campaignVins.filter((row) => {
        const done = row.completionStatus !== 'NOT_STARTED';
        const matchFilter =
          filter === 'ALL' ||
          (filter === 'INVITED' && row.invited) ||
          (filter === 'NOT_INVITED' && !row.invited) ||
          (filter === 'DONE' && done);
        const text = `${row.vin} ${row.plate} ${row.customer}`.toLowerCase();
        return matchFilter && text.includes(query.toLowerCase());
      }),
    [campaignVins, filter, query],
  );

  const flashMessage = (message: string) => {
    setFlash(message);
    setTimeout(() => setFlash(null), 3500);
  };

  const invite = (ids: string[], message: string) => {
    setVins((current) =>
      current.map((row) =>
        ids.includes(row.vin + row.campaignId) && !row.invited
          ? { ...row, invited: true, invitedAt: new Date().toISOString() }
          : row,
      ),
    );
    flashMessage(message);
  };

  const inviteAll = () => {
    if (!selected) return;
    const pending = campaignVins.filter((row) => !row.invited);
    if (pending.length === 0) return;
    setVins((current) =>
      current.map((row) =>
        row.campaignId === selected.id && !row.invited ? { ...row, invited: true, invitedAt: new Date().toISOString() } : row,
      ),
    );
    flashMessage(`Đã gửi lời mời (mô phỏng) tới ${pending.length} khách của ${selected.code}.`);
  };

  const create = () => {
    if (!form.code || !form.title || !form.taskName) return;
    const id = `rc-${String(campaigns.length + 1).padStart(4, '0')}`;
    const campaign: RecallCampaign = {
      id,
      code: form.code.trim().toUpperCase(),
      title: form.title,
      description: 'Chiến dịch tạo tại đại lý từ danh sách VIN của hãng.',
      status: 'ACTIVE',
      remedy: form.remedy,
      taskName: form.taskName,
      requiredPartCode: form.partCode || undefined,
      partStatus: form.partCode ? 'ORDERED' : 'READY',
      laborHours: 0.8,
      issuedAt: new Date().toISOString(),
      source: 'Nội bộ',
    };
    const newVins: RecallVin[] = form.vins
      .split(/[\n,;\s]+/)
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean)
      .map((vin) => ({
        campaignId: id,
        vin,
        plate: '—',
        model: '—',
        customer: 'Chưa đối chiếu',
        phone: '—',
        soldAt: new Date().toISOString(),
        invited: false,
        completionStatus: 'NOT_STARTED',
      }));
    setCampaigns((current) => [campaign, ...current]);
    setVins((current) => [...newVins, ...current]);
    setSelectedId(id);
    setForm(EMPTY_FORM);
    setCreateOpen(false);
    flashMessage(`Đã nhập chiến dịch ${campaign.code} với ${newVins.length} VIN.`);
  };

  const invited = campaignVins.filter((row) => row.invited).length;
  const completed = campaignVins.filter((row) => row.completionStatus === 'COMPLETED').length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Bảo hành & triệu hồi · Chuyên viên bảo hành"
        title="Chiến dịch triệu hồi"
        sub="Nhận danh sách VIN từ hãng, lọc xe đã bán, mời khách và tự gắn hạng mục khi xe vào xưởng."
        actions={
          <>
            <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
              {campaigns.filter((campaign) => campaign.status === 'ACTIVE').length} đang hiệu lực
            </Badge>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus size={15} /> Nhập chiến dịch
            </Button>
          </>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Card className="self-start">
          <CardHead title="Chiến dịch" sub={`${campaigns.length} chiến dịch từ hãng/nội bộ`} />
          <div className="flex flex-col gap-1.5 p-2">
            {campaigns.map((campaign) => {
              const rows = vins.filter((row) => row.campaignId === campaign.id);
              const done = rows.filter((row) => row.completionStatus === 'COMPLETED').length;
              return (
                <button
                  key={campaign.id}
                  type="button"
                  onClick={() => setSelectedId(campaign.id)}
                  className={cn(
                    'rounded-xl border p-3 text-left transition-colors',
                    campaign.id === selected?.id ? 'border-ink bg-mist/60' : 'border-line hover:border-ink/20',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-muted">{campaign.code}</span>
                    <Badge tone={statusOf(campaign.status).tone}>{statusOf(campaign.status).label}</Badge>
                  </div>
                  <p className="mt-1 text-[12.5px] font-extrabold text-ink">{campaign.title}</p>
                  <p className="mt-0.5 text-[10.5px] text-muted">
                    {REMEDY_LABEL[campaign.remedy]} · {rows.length} VIN
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-mist-2">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${rows.length ? (done / rows.length) * 100 : 0}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-muted">
                      {done}/{rows.length} xong
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {selected ? (
          <div className="flex flex-col gap-4">
            <Card>
              <CardHead
                title={selected.title}
                sub={`${selected.code} · ${selected.source} · ban hành ${formatDate(selected.issuedAt)}`}
                action={<Badge tone={statusOf(selected.status).tone}>{statusOf(selected.status).label}</Badge>}
              />
              <div className="grid gap-2 p-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  ['Biện pháp', REMEDY_LABEL[selected.remedy]],
                  ['Hạng mục tự gắn', selected.taskName],
                  ['Giờ công', `${selected.laborHours} giờ`],
                  ['Phạm vi', `${campaignVins.length} VIN xe đã bán`],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-line p-2.5 text-[11.5px]">
                    <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
                    <p className="mt-0.5 font-bold text-ink">{value}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 text-[11px]">
                <PackageCheck size={13} className="text-muted" />
                <span className="text-muted">Phụ tùng thu hồi:</span>
                <span className="font-mono font-bold text-ink">{selected.requiredPartCode ?? 'Không cần'}</span>
                <Badge tone={statusOf(selected.partStatus).tone}>{statusOf(selected.partStatus).label}</Badge>
                <span className="ml-auto text-muted">
                  Đã mời {invited}/{campaignVins.length} · hoàn tất {completed}
                </span>
              </div>
            </Card>

            <Card>
              <CardHead
                title="Danh sách VIN bị ảnh hưởng"
                sub="Chỉ gồm xe đã bán; khách chưa mời được đánh dấu để liên hệ."
                action={
                  <Button size="sm" onClick={inviteAll} disabled={campaignVins.every((row) => row.invited)}>
                    <Send size={12} /> Mời tất cả chưa gửi
                  </Button>
                }
              />
              <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
                <SearchInput value={query} onChange={setQuery} placeholder="Tìm VIN, biển số, khách…" className="w-full sm:w-64" />
                <Segmented
                  value={filter}
                  onChange={setFilter}
                  items={[
                    { id: 'ALL', label: 'Tất cả', count: campaignVins.length },
                    { id: 'NOT_INVITED', label: 'Chưa mời' },
                    { id: 'INVITED', label: 'Đã mời' },
                    { id: 'DONE', label: 'Đã xử lý' },
                  ]}
                />
              </div>
              <DataTable
                rows={visibleVins}
                rowKey={(row) => `${row.campaignId}-${row.vin}`}
                columns={[
                  {
                    key: 'vin',
                    header: 'VIN',
                    render: (row) => (
                      <div>
                        <p className="font-mono text-[10.5px] text-ink">{row.vin}</p>
                        <p className="text-[10.5px] text-muted">{row.plate}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'vehicle',
                    header: 'Xe / Khách hàng',
                    render: (row) => (
                      <div>
                        <p className="font-semibold text-ink">{row.model}</p>
                        <p className="text-[11px] text-muted">
                          {row.customer} · {row.phone}
                        </p>
                      </div>
                    ),
                  },
                  {
                    key: 'soldAt',
                    header: 'Ngày bán',
                    render: (row) => <span className="tabular-nums">{formatDate(row.soldAt)}</span>,
                  },
                  {
                    key: 'invited',
                    header: 'Lời mời',
                    render: (row) => (
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone={row.invited ? 'success' : 'neutral'}>{row.invited ? 'Đã mời' : 'Chưa mời'}</Badge>
                        {row.invitedAt ? <span className="text-[9.5px] text-muted">{formatDateTime(row.invitedAt)}</span> : null}
                      </div>
                    ),
                  },
                  {
                    key: 'completion',
                    header: 'Hoàn thành',
                    render: (row) => (
                      <Badge tone={statusOf(row.completionStatus).tone}>{statusOf(row.completionStatus).label}</Badge>
                    ),
                  },
                  {
                    key: 'action',
                    header: '',
                    align: 'right',
                    render: (row) =>
                      row.invited ? null : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => invite([row.vin + row.campaignId], `Đã mời ${row.customer} (${row.plate}) — mô phỏng.`)}
                        >
                          <Send size={12} /> Mời
                        </Button>
                      ),
                  },
                ]}
              />
            </Card>

            <p className="flex flex-col gap-1 text-[10.5px] text-muted">
              <span className="flex items-center gap-1.5">
                <CarFront size={11} /> Khi tạo Job Card từ lịch hẹn, BE tự gắn hạng mục “{selected.taskName}” vào Job Card; chi phí hãng chưa được trừ tự động.
              </span>
              <span className="flex items-center gap-1.5">
                <Megaphone size={11} /> Mời khách hiện chỉ đánh dấu trong DB; gửi email/SMS chưa được BE triển khai.
              </span>
            </p>
          </div>
        ) : null}
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nhập chiến dịch triệu hồi từ hãng"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Hủy
            </Button>
            <Button onClick={create} disabled={!form.code || !form.title || !form.taskName}>
              Tạo chiến dịch
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Mã chiến dịch" required>
            <Input value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} placeholder="RECALL-DEMO-003" className="font-mono" />
          </Field>
          <Field label="Biện pháp">
            <Select value={form.remedy} onChange={(event) => setForm({ ...form, remedy: event.target.value as RecallRemedy })}>
              {Object.entries(REMEDY_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tiêu đề" required className="sm:col-span-2">
            <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Mô tả đợt triệu hồi" />
          </Field>
          <Field label="Hạng mục tự gắn vào Job Card" required className="sm:col-span-2">
            <Input value={form.taskName} onChange={(event) => setForm({ ...form, taskName: event.target.value })} placeholder="Thay cụm cảm biến túi khí hành khách" />
          </Field>
          <Field label="Mã phụ tùng thu hồi">
            <Input value={form.partCode} onChange={(event) => setForm({ ...form, partCode: event.target.value })} placeholder="89173-0K010" className="font-mono" />
          </Field>
          <Field label="Danh sách VIN" hint="Mỗi dòng một VIN, có thể dán từ file hãng" className="sm:col-span-2">
            <Textarea
              value={form.vins}
              onChange={(event) => setForm({ ...form, vins: event.target.value })}
              placeholder={'MR0KB3CD500123401\nMR0KB3CD500123388'}
              className="font-mono text-[11px]"
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
