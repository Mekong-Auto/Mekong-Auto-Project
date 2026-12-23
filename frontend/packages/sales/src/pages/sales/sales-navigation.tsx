import { createContext, useContext } from 'react';

const SalesBasePath = createContext('/staff/sales');

export const SalesNavigationProvider = SalesBasePath.Provider;

export function useSalesBasePath() {
  return useContext(SalesBasePath);
}
