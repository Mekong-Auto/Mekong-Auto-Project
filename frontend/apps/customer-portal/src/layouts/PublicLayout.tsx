import { Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { Navbar } from '../components/site/Navbar';
import { Footer } from '../components/site/Footer';

export function PublicLayout() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <div className="print-hide">
        <Navbar />
      </div>
      <main className="flex-1">
        <Outlet />
      </main>
      <div className="print-hide">
        <Footer />
      </div>
    </div>
  );
}
