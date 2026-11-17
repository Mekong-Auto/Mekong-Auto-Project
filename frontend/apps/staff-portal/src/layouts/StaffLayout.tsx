import { useRoutes } from 'react-router-dom';
import { partsRoutes } from '../routes/parts-routes';
import { PartsCatalogPage } from '../pages/parts/PartsCatalogPage';

export function StaffLayout() {
  const element = useRoutes(partsRoutes);

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <main className="mx-auto max-w-7xl">
        {element || <PartsCatalogPage />}
      </main>
    </div>
  );
}
