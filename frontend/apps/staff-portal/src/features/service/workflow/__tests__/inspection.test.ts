import { describe, expect, it } from 'vitest';
import type { StaffInspectionGroup, StaffInspectionPackage } from '@mekong/api-client';
import {
  buildInspectionNote,
  createInspectionCatalog,
  describeInspectionDiscount,
  encodeInspectionResults,
  inspectionFeeQuote,
  inspectionGroupBrief,
  inspectionGroupTag,
  inspectionGroupsFor,
  inspectionPackageOf,
  inspectionProgress,
  inspectionSelectionLabel,
  parseInspectionGroupTag,
  parseInspectionProposal,
  parseInspectionResults,
  parseInspectionSelection,
} from '../inspection';

const GROUP_ITEMS: Record<string, string[]> = {
  ENGINE: [
    'Mức dầu máy & hiện tượng rò rỉ',
    'Tiếng kêu/rung bất thường khi nổ máy',
    'Màu khói, khí thải',
    'Hộp số, côn, cầu',
    'Đai dẫn động, bơm nước',
    'Hệ thống nhiên liệu/cao áp',
  ],
  BRAKE: [
    'Độ dày má phanh, tình trạng đĩa phanh',
    'Dầu phanh & rò rỉ',
    'Phanh tay, trợ lực phanh',
    'Đèn báo/cảm biến phanh',
    'Thử phanh khi xe chạy',
  ],
  STEERING: ['Vô lăng, thước lái, độ rơ', 'Giảm xóc, lò xo, rotuyn'],
  ELECTRICAL: ['Ắc quy, máy phát, đề', 'Đọc lỗi OBD (theo gói)'],
  AC: ['Độ lạnh & áp suất ga', 'Dàn nóng/dàn lạnh, rò rỉ'],
  TIRES: ['Độ mòn, vết nứt, tuổi lốp', 'Áp suất lốp'],
  BODY: ['Trầy xước, móp, tình trạng sơn', 'Kính, gương, cửa, khoá'],
  FLUIDS: ['Dầu máy, dầu hộp số', 'Nước làm mát, nước rửa kính'],
  OPERATION: ['Chạy thử ở tốc độ thấp/trung bình', 'Tiếng động, rung khi tăng tốc, phanh, đánh lái'],
};

const GROUP_NAMES: Record<string, string> = {
  ENGINE: 'Động cơ & truyền động',
  BRAKE: 'Phanh',
  STEERING: 'Lái & gầm',
  ELECTRICAL: 'Điện & điện tử',
  AC: 'Điều hoà & làm mát',
  TIRES: 'Lốp & bánh',
  BODY: 'Thân vỏ & nội thất',
  FLUIDS: 'Dầu & dung dịch',
  OPERATION: 'Vận hành & chạy thử',
};

const rawGroups: StaffInspectionGroup[] = Object.keys(GROUP_ITEMS).map((code) => ({
  code,
  name: GROUP_NAMES[code],
  summary: `Tóm tắt ${code}`,
  items: JSON.stringify(GROUP_ITEMS[code]),
}));

const allCodes = Object.keys(GROUP_ITEMS);

const rawPackages: StaffInspectionPackage[] = [
  {
    code: 'GENERAL',
    name: 'Tổng quát',
    summary: 'Kiểm tra toàn xe bằng quan sát và đo cơ bản, không đọc lỗi sâu.',
    selectionMode: 'ALL',
    minSystems: 9,
    includedSystems: 9,
    includedSystemCodes: allCodes,
    basePrice: 300000,
    extraSystemPrice: 0,
    repairDiscountPercent: 100,
    durationMinutes: 60,
    active: true,
  },
  {
    code: 'TOPIC',
    name: 'Chuyên đề',
    summary: 'Kiểm tra sâu các hệ thống khách chọn; từ hệ thống thứ ba tính phụ phí.',
    selectionMode: 'SELECT',
    minSystems: 1,
    includedSystems: 2,
    includedSystemCodes: ['ENGINE', 'BRAKE'],
    basePrice: 600000,
    extraSystemPrice: 50000,
    repairDiscountPercent: 50,
    durationMinutes: 90,
    active: true,
  },
  {
    code: 'ADVANCED',
    name: 'Chuyên sâu',
    summary: 'Kiểm tra chuyên sâu các hệ thống khách chọn; từ hệ thống thứ tư tính phụ phí.',
    selectionMode: 'SELECT',
    minSystems: 1,
    includedSystems: 3,
    includedSystemCodes: ['ENGINE', 'BRAKE', 'STEERING'],
    basePrice: 1000000,
    extraSystemPrice: 100000,
    repairDiscountPercent: 30,
    durationMinutes: 120,
    active: true,
  },
];

const catalog = createInspectionCatalog(rawPackages, rawGroups);

describe('danh mục gói kiểm tra từ API catalog', () => {
  it('ánh xạ đúng gói đang bán với mã ổn định và bỏ qua mã lạ', () => {
    expect(catalog.packages.map((item) => item.code)).toEqual(['GENERAL', 'TOPIC', 'ADVANCED']);
    expect(inspectionPackageOf('general', catalog)?.name).toBe('Tổng quát');
    expect(inspectionPackageOf('khong-co', catalog)).toBeNull();
    expect(inspectionPackageOf(null, catalog)).toBeNull();
  });

  it('đọc items dạng chuỗi JSON hoặc mảng và chuẩn hoá selectionMode SELECT', () => {
    expect(catalog.groupByCode.get('BRAKE')?.items).toHaveLength(5);
    const withArray = createInspectionCatalog(
      rawPackages,
      [{ code: 'AC', name: 'Điều hoà', summary: 'x', items: ['Mục A', 'Mục B'] }],
    );
    expect(withArray.groupByCode.get('AC')?.items).toEqual(['Mục A', 'Mục B']);
    expect(inspectionPackageOf('TOPIC', catalog)?.systemSelection).toBe('CHOOSE_MULTIPLE');
    expect(inspectionPackageOf('GENERAL', catalog)?.systemSelection).toBe('ALL');
  });

  it('gói Tổng quát phủ toàn bộ nhóm, gồm cả vận hành/chạy thử', () => {
    const pkg = inspectionPackageOf('GENERAL', catalog)!;
    const groups = inspectionGroupsFor(pkg, undefined, catalog);
    expect(groups).toHaveLength(rawGroups.length);
    expect(groups.map((group) => group.code)).toContain('OPERATION');
    expect(pkg.systemSelection).toBe('ALL');
    expect(pkg.deepScan).toBe(false);
  });

  it('gói Chuyên đề/Chuyên sâu chỉ lấy đúng hệ thống khách chọn', () => {
    const topic = inspectionPackageOf('TOPIC', catalog)!;
    const picked = inspectionGroupsFor(topic, ['engine', 'BRAKE', 'khong-co'], catalog);
    expect(picked.map((group) => group.code)).toEqual(['ENGINE', 'BRAKE']);
    expect(inspectionGroupsFor(topic, [], catalog)).toEqual([]);
    expect(inspectionGroupsFor(topic, null, catalog)).toEqual([]);
    expect(inspectionPackageOf('ADVANCED', catalog)!.deepScan).toBe(true);
  });
});

describe('quy tắc phí kiểm tra', () => {
  const general = inspectionPackageOf('GENERAL', catalog)!;
  const topic = inspectionPackageOf('TOPIC', catalog)!;
  const advanced = inspectionPackageOf('ADVANCED', catalog)!;

  it('chỉ kiểm tra hoặc chưa quyết định thì thu đủ giá gói', () => {
    for (const resolution of ['PENDING', 'INSPECTION_ONLY'] as const) {
      const quote = inspectionFeeQuote(general, resolution);
      expect(quote.base).toBe(300_000);
      expect(quote.discount).toBe(0);
      expect(quote.payable).toBe(300_000);
    }
  });

  it('đồng ý sửa áp đúng miễn 100% / giảm 50% / giảm 30%', () => {
    expect(inspectionFeeQuote(general, 'REPAIR')).toMatchObject({ discount: 300_000, payable: 0 });
    expect(inspectionFeeQuote(topic, 'REPAIR')).toMatchObject({ discount: 300_000, payable: 300_000 });
    expect(inspectionFeeQuote(advanced, 'REPAIR')).toMatchObject({ discount: 300_000, payable: 700_000 });
  });

  it('mô tả chính sách bằng tiếng Việt', () => {
    expect(describeInspectionDiscount(general.repairDiscount)).toBe('miễn 100% phí kiểm tra');
    expect(describeInspectionDiscount(topic.repairDiscount)).toBe('giảm 50% phí kiểm tra');
    expect(describeInspectionDiscount({ type: 'AMOUNT', value: 120_000 })).toBe('giảm 120.000 đ phí kiểm tra');
  });
});

describe('token gói trong ghi chú đặt lịch/tiếp nhận', () => {
  it('ghi và đọc lại đúng gói + hệ thống + lời khách', () => {
    const note = buildInspectionNote({
      packageCode: 'topic',
      systems: ['engine', 'BRAKE'],
      note: 'Kêu gầm khi qua đường xấu',
    });
    expect(note).toContain('[CHỈ KIỂM TRA]');
    expect(note).toContain('[KIỂM TRA:TOPIC]');
    expect(note).toContain('[HỆ THỐNG:ENGINE,BRAKE]');

    const parsed = parseInspectionSelection(note);
    expect(parsed.isInspection).toBe(true);
    expect(parsed.packageCode).toBe('TOPIC');
    expect(parsed.systems).toEqual(['ENGINE', 'BRAKE']);
    expect(parsed.body).toBe('Kêu gầm khi qua đường xấu');
  });

  it('vẫn nhận diện lịch cũ chỉ có tiền tố [CHỈ KIỂM TRA]', () => {
    const parsed = parseInspectionSelection('[CHỈ KIỂM TRA] Xe bị rung khi phanh');
    expect(parsed.isInspection).toBe(true);
    expect(parsed.packageCode).toBeUndefined();
    expect(parsed.systems).toEqual([]);
    expect(parsed.body).toBe('Xe bị rung khi phanh');
    expect(inspectionSelectionLabel('[CHỈ KIỂM TRA]', catalog)).toBe('Kiểm tra');
  });

  it('bỏ tiền tố sửa chữa theo yêu cầu và đọc token không phân biệt hoa thường', () => {
    const repair = parseInspectionSelection('[SỬA CHỮA THEO YÊU CẦU] Thay má phanh');
    expect(repair.isInspection).toBe(false);
    expect(repair.body).toBe('Thay má phanh');

    const lower = parseInspectionSelection('[chỉ kiểm tra] [kiểm tra:general] [hệ thống:body]');
    expect(lower.packageCode).toBe('GENERAL');
    expect(lower.systems).toEqual(['BODY']);
  });

  it('nhãn danh sách hiển thị gói và tên hệ thống', () => {
    expect(inspectionSelectionLabel('[CHỈ KIỂM TRA] [KIỂM TRA:TOPIC] [HỆ THỐNG:AC,ENGINE]', catalog)).toBe(
      'Kiểm tra Chuyên đề · Điều hoà & làm mát, Động cơ & truyền động',
    );
    expect(inspectionSelectionLabel('Khách thay dầu', catalog)).toBeNull();
  });
});

describe('kết quả kiểm tra có cấu trúc trong notes hạng mục', () => {
  it('ghi/đọc lại kết quả và giữ nguyên phần hướng dẫn phía trên', () => {
    const brake = catalog.groupByCode.get('BRAKE')!;
    const notes = [
      inspectionGroupBrief({
        packageName: 'Chuyên đề',
        group: brake,
        deepScan: false,
        symptoms: 'Rung khi phanh',
        note: 'Khách chờ lấy buổi sáng',
      }),
      encodeInspectionResults([
        { groupCode: 'BRAKE', item: 'Độ dày má phanh, tình trạng đĩa phanh', status: 'NEEDS_WORK', note: 'Má trước còn 2mm', proposal: 'Thay má phanh trước | 1.5 | 250000' },
        { groupCode: 'BRAKE', item: 'Dầu phanh & rò rỉ', status: 'PASS', note: '', proposal: '' },
        { groupCode: 'BRAKE', item: 'Phanh tay, trợ lực phanh', status: 'NOT_CHECKED', note: '', proposal: '' },
      ]),
    ].join('\n\n');

    const parsed = parseInspectionResults(notes);
    expect(parsed.body).toContain('[NHÓM:BRAKE]');
    expect(parsed.body).toContain('Triệu chứng khách khai: Rung khi phanh');
    expect(parsed.results).toHaveLength(2);
    expect(parsed.results[0]).toMatchObject({
      groupCode: 'BRAKE',
      status: 'NEEDS_WORK',
      note: 'Má trước còn 2mm',
      proposal: 'Thay má phanh trước; 1.5; 250000',
    });
    expect(parseInspectionProposal(parsed.results[0].proposal)).toMatchObject({
      name: 'Thay má phanh trước',
      hours: 1.5,
      rate: 250_000,
    });
    expect(parsed.results[1].status).toBe('PASS');
  });

  it('không ghi đè khi chưa nhập gì và không nhận trạng thái lạ', () => {
    expect(encodeInspectionResults([
      { groupCode: 'BRAKE', item: 'A', status: 'NOT_CHECKED', note: '', proposal: '' },
    ])).toBe('');

    const parsed = parseInspectionResults(
      '[KẾT QUẢ KIỂM TRA]\nBRAKE|A|SAI_TRANG_THAI|ghi chú|\nBRAKE|B|PASS||\n[/KẾT QUẢ KIỂM TRA]',
    );
    expect(parsed.results.map((row) => row.item)).toEqual(['B']);
  });

  it('loại bỏ ký tự | và xuống dòng trong ghi chú để không phá định dạng', () => {
    const block = encodeInspectionResults([
      { groupCode: 'AC', item: 'Độ lạnh & áp suất ga', status: 'PASS', note: 'Đo | 8°C\nđạt', proposal: '' },
    ]);
    const parsed = parseInspectionResults(block);
    expect(parsed.results[0].note).toBe('Đo 8°C đạt');
  });

  it('đọc đề xuất sửa dạng Tên | giờ công | đơn giá', () => {
    expect(parseInspectionProposal('Má phanh trước | 1,5 | 250.000đ')).toMatchObject({
      name: 'Má phanh trước',
      hours: 1.5,
      rate: 250_000,
    });
    expect(parseInspectionProposal('Chỉ có tên')).toMatchObject({
      name: 'Chỉ có tên',
      hours: undefined,
      rate: undefined,
    });
    expect(parseInspectionProposal('   ')).toBeNull();
  });

  it('đếm đúng tiến độ Đạt / Cần xử lý trên phạm vi gói', () => {
    const brake = catalog.groupByCode.get('BRAKE')!;
    const results = brake.items.map((item, index) => ({
      groupCode: 'BRAKE',
      item,
      status: index === 0 ? ('PASS' as const) : index === 1 ? ('NEEDS_WORK' as const) : ('NOT_CHECKED' as const),
      note: '',
      proposal: '',
    }));
    expect(inspectionProgress(results, [brake])).toEqual({
      total: brake.items.length,
      checked: 2,
      pass: 1,
      needsWork: 1,
    });
  });
});

describe('thẻ nhóm giao xưởng', () => {
  it('ghi/đọc thẻ nhóm và giữ hướng dẫn cho KTV', () => {
    const group = catalog.groupByCode.get('ENGINE')!;
    const brief = inspectionGroupBrief({
      packageName: 'Chuyên sâu',
      group,
      deepScan: true,
      symptoms: 'Khói trắng khi nổ máy',
      note: 'Khách cần xe trước 17h',
    });
    expect(parseInspectionGroupTag(brief)).toBe('ENGINE');
    expect(inspectionGroupTag('engine')).toBe('[NHÓM:ENGINE]');
    expect(brief).toContain('đọc lỗi OBD');
    expect(brief).toContain('Khói trắng khi nổ máy');
    expect(brief).toContain('Khách cần xe trước 17h');
    expect(parseInspectionGroupTag('không có thẻ')).toBeNull();
  });
});
