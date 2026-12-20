import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { SalesQuotation, TestDriveAppointment } from '../types/database';

export type SavedDemoTestDrive = Pick<TestDriveAppointment,
  'appointment_id' | 'lead_id' | 'vehicle_inventory_id' | 'sales_staff_id' | 'appointment_date' | 'status' | 'feedback_notes'
> & {
  customer_name: string;
  vehicle_name: string;
};

export type SavedDemoQuotation = SalesQuotation & {
  quotation_id: string;
  customer_name: string;
  vehicle_name: string;
  created_at: string;
};

type DemoRecord = {
  testDrives: SavedDemoTestDrive;
  quotations: SavedDemoQuotation;
};

const HISTORY_KEY = 'mekong.sales.demo.v1';

export function readDemoSalesRecords<K extends keyof DemoRecord>(kind: K): DemoRecord[K][] {
  const key = `${HISTORY_KEY}.${kind}`;
  if (Platform.OS === 'web') {
    const storage = globalThis.localStorage;
    if (!storage) return [];
    const records: DemoRecord[K][] = [];
    for (let index = 0; index < storage.length; index++) {
      const entryKey = storage.key(index);
      if (!entryKey?.startsWith(`${key}.`)) continue;
      const value = storage.getItem(entryKey);
      if (value) records.push(JSON.parse(value) as DemoRecord[K]);
    }
    return records;
  }

  const directory = new Directory(Paths.document, key);
  if (!directory.exists) return [];
  return directory.list()
    .filter((entry): entry is File => entry instanceof File && entry.name.endsWith('.json'))
    .map((file) => JSON.parse(file.textSync()) as DemoRecord[K]);
}

export function saveDemoSalesRecord<K extends keyof DemoRecord>(
  kind: K,
  id: string,
  record: DemoRecord[K]
): void {
  const key = `${HISTORY_KEY}.${kind}`;
  const contents = JSON.stringify(record);
  try {
    if (Platform.OS === 'web') {
      globalThis.localStorage.setItem(`${key}.${id}`, contents);
      return;
    }

    const directory = new Directory(Paths.document, key);
    directory.create({ idempotent: true });
    // Publish a completed file so the history reader never loads an in-progress write.
    const temporary = new File(directory, `${id}.tmp`);
    temporary.create();
    temporary.writeSync(contents);
    temporary.moveSync(new File(directory, `${id}.json`));
  } catch (cause) {
    throw new Error('Chưa lưu được phiếu demo trên thiết bị. Vui lòng thử lại.', { cause });
  }
}
