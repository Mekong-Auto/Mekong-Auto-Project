import { useEffect, useLayoutEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { StaffSidebar } from './StaffSidebar';
import { StaffHeader } from './StaffHeader';
import { CommandPalette } from './CommandPalette';
import { PartsAssistantDrawer } from '../features/parts';

export function StaffLayout() {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useLayoutEffect(() => {
    if (pathname.startsWith('/staff/parts/')) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [pathname]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <div className="min-h-screen bg-mist">
      <div className="lg:grid lg:grid-cols-[248px_1fr]">
        <div data-staff-sidebar="true" className="sticky top-0 hidden h-screen lg:block">
          <StaffSidebar />
        </div>

        <div className="flex min-h-screen min-w-0 flex-col">
          <StaffHeader onOpenMenu={() => setMobileOpen(true)} onOpenPalette={() => setPaletteOpen(true)} />
          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 md:px-6 md:py-6">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Sidebar mobile */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-[75] lg:hidden">
          <div className="fade-in absolute inset-0 bg-ink/40" onClick={() => setMobileOpen(false)} />
          <div className="slide-in absolute inset-y-0 left-0 w-[248px] bg-sidebar">
            <StaffSidebar onClose={() => setMobileOpen(false)} />
          </div>
        </div>
      ) : null}

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <PartsAssistantDrawer />
    </div>
  );
}
