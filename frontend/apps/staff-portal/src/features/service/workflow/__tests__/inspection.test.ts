import { describe, expect, it } from 'vitest';
import {
  ACTIVE_INSPECTION_PACKAGES,
  INSPECTION_GROUPS,
  buildInspectionNote,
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

describe('danh mục gói kiểm tra', () => {
  it('có 3 gói đang bán với mã ổn định', () => {
    expect(ACTIVE_INSPECTION_PACKAGES.map((item) => item.code)).toEqual(['GENERAL', 'TOPIC', 'ADVANCED']);
    expect(inspectionPackageOf('general')?.name).toBe('Tổng quát');
    expect(inspectionPackageOf('khong-co')).toBeNull();
    expect(inspectionPackageOf(null)).toBeNull();
  });

  it('gói Tổng quát phủ toàn bộ nhóm, gồm cả vận hành/chạy thử', () => {
    const pkg = inspectionPackageOf('GENERAL')!;
    const groups = inspectionGroupsFor(pkg);
    expect(groups).toHaveLength(INSPECTION_GROUPS.length);
    expect(groups.map((group) => group.code)).toContain('OPERATION');
    expect(pkg.systemSelection).toBe('ALL');
    expect(pkg.deepScan).toBe(false);
  });

  it('gói Chuyên đề/Chuyên sâu chỉ lấy đúng hệ thống khách chọn', () => {
    const topic = inspectionPackageOf('TOPIC')!;
    const picked = inspectionGroupsFor(topic, ['engine', 'BRAKE', 'khong-co']);
    expect(picked.map((group) => group.code)).toEqual(['ENGINE', 'BRAKE']);
    expect(inspectionGroupsFor(topic, [])).toEqual([]);
    expect(inspectionGroupsFor(topic, null)).toEqual([]);
    expect(inspectionPackageOf('ADVANCED')!.deepScan).toBe(true);
  });
});

describe('quy tắc phí kiểm tra', () => {
  const general = inspectionPackageOf('GENERAL')!;
  const topic = inspectionPackageOf('TOPIC')!;
  const advanced = inspectionPackageOf('ADVANCED')!;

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
    expect(inspectionSelectionLabel('[CHỈ KIỂM TRA]')).toBe('Kiểm tra');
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
    expect(inspectionSelectionLabel('[CHỈ KIỂM TRA] [KIỂM TRA:TOPIC] [HỆ THỐNG:AC,ENGINE]')).toBe(
      'Kiểm tra Chuyên đề · Điều hoà & làm mát, Động cơ & truyền động',
    );
    expect(inspectionSelectionLabel('Khách thay dầu')).toBeNull();
  });
});

describe('kết quả kiểm tra có cấu trúc trong notes hạng mục', () => {
  it('ghi/đọc lại kết quả và giữ nguyên phần hướng dẫn phía trên', () => {
    const notes = [
      inspectionGroupBrief({
        packageName: 'Chuyên đề',
        group: INSPECTION_GROUPS[1],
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
    const brake = INSPECTION_GROUPS.find((group) => group.code === 'BRAKE')!;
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
    const group = INSPECTION_GROUPS.find((item) => item.code === 'ENGINE')!;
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
