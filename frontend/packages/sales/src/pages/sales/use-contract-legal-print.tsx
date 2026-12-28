import { useEffect, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { ContractLegalPrintSheet, contractLegalPrintFits, type ContractLegalPrintData } from './ContractLegalPrintSheet';

export function useContractLegalPrint() {
  const [data, setData] = useState<ContractLegalPrintData>();
  const [printError, setPrintError] = useState('');

  useEffect(() => {
    const clear = () => setData(undefined);
    window.addEventListener('afterprint', clear);
    return () => window.removeEventListener('afterprint', clear);
  }, []);

  function print(next: ContractLegalPrintData) {
    flushSync(() => {
      setPrintError('');
      setData(next);
    });
    const sheet = document.getElementById('contract-legal-print-sheet');
    if (!sheet || !contractLegalPrintFits(sheet)) {
      setData(undefined);
      setPrintError('Nội dung vượt quá khổ A4. Vui lòng kiểm tra các trường dài trước khi in.');
      return;
    }
    window.print();
  }

  function printSummary() {
    if (data) flushSync(() => setData(undefined));
    window.print();
  }

  return { print, printError, printSummary, printSheet: data ? createPortal(<ContractLegalPrintSheet data={data} />, document.body) : null };
}
