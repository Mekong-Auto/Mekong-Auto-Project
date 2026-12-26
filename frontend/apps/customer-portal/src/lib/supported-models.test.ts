import { describe, expect, it } from 'vitest';
import { isSupportedVehicleModel, supportedModelCode } from './supported-models';

describe('supported-models — chuẩn hóa tên dòng xe kèm prefix Toyota và modelCode', () => {
  it('nhận diện tên dòng xe chuẩn có hoặc không có prefix Toyota', () => {
    expect(supportedModelCode('Camry')).toBe('CAMRY');
    expect(supportedModelCode('Toyota Camry')).toBe('CAMRY');
    expect(supportedModelCode('TOYOTA  Corolla   Cross')).toBe('COROLLA-CROSS');
    expect(supportedModelCode('Toyota Veloz-Cross')).toBe('VELOZ-CROSS');
    expect(supportedModelCode('Toyota Innova_Cross')).toBe('INNOVA-CROSS');
    expect(isSupportedVehicleModel('Toyota Hilux Revo')).toBe(true);
  });

  it('ưu tiên modelCode khi tên hiển thị khác chuẩn', () => {
    expect(supportedModelCode('Camry 2.5Q Hybrid 2026', 'CAMRY')).toBe('CAMRY');
    expect(supportedModelCode('Xe gia đình', 'corolla_cross')).toBe('COROLLA-CROSS');
    expect(isSupportedVehicleModel('Unknown Label', 'FORTUNER')).toBe(true);
  });

  it('trả null/false cho dòng xe ngoài danh mục hoặc rỗng', () => {
    expect(supportedModelCode('Mazda CX-5')).toBeNull();
    expect(supportedModelCode('Toyota Yaris Cross', 'YARIS-CROSS')).toBeNull();
    expect(isSupportedVehicleModel('', null)).toBe(false);
  });
});
