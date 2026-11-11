import { AppProviders } from './app/providers';
import { StaffLayout } from './layouts/StaffLayout';

export function App() {
  return (
    <AppProviders>
      <StaffLayout />
    </AppProviders>
  );
}
