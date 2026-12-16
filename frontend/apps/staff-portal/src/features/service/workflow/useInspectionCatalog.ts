import { useQuery } from '@tanstack/react-query';
import { listStaffInspectionGroups, listStaffInspectionPackages } from '@mekong/api-client';
import {
  createInspectionCatalog,
  EMPTY_INSPECTION_CATALOG,
  type InspectionCatalog,
} from './inspection';

export const INSPECTION_CATALOG_QUERY_KEY = ['staff-inspection-catalog'] as const;

export function useInspectionCatalog() {
  const query = useQuery({
    queryKey: INSPECTION_CATALOG_QUERY_KEY,
    queryFn: async () => {
      const [packages, groups] = await Promise.all([
        listStaffInspectionPackages(),
        listStaffInspectionGroups(),
      ]);
      return createInspectionCatalog(packages, groups);
    },
    staleTime: 5 * 60_000,
  });
  const catalog: InspectionCatalog = query.data ?? EMPTY_INSPECTION_CATALOG;
  return { ...query, catalog };
}
