import { getSalesApi, patchSalesApi, postSalesApi, SalesApiError } from './sales-api';

export interface RegistrationEstimate {
  taxFeeEstimated: number | string;
  plateFeeEstimated: number | string;
  inspectionFeeEstimated: number | string;
  serviceFee: number | string;
}

export interface RegistrationExpense extends RegistrationEstimate {
  caseCode: string;
  status:
    | 'NOT_STARTED'
    | 'PREPARING'
    | 'SUBMITTED'
    | 'PROCESSING'
    | 'COMPLETED'
    | 'SETTLED'
    | 'CANCELLED';
  estimatedTotal: number | string;
  totalCollected: number | string;
  totalActualSpent: number | string;
  refundOrSupplementAmount: number | string | null;
}

function path(contractId: string) {
  return `contracts/${encodeURIComponent(contractId)}/registration-expense`;
}

export async function getRegistrationExpense(contractId: string, token: string) {
  try {
    return (await getSalesApi<RegistrationExpense>(path(contractId), token)).data;
  } catch (error) {
    if (error instanceof SalesApiError && error.code === 'REGISTRATION_EXPENSE_NOT_FOUND')
      return null;
    throw error;
  }
}

export async function saveRegistrationEstimate(
  contractId: string,
  token: string,
  estimate: RegistrationEstimate,
  exists: boolean,
) {
  const call = exists ? patchSalesApi<RegistrationExpense> : postSalesApi<RegistrationExpense>;
  return (await call(path(contractId), token, estimate)).data;
}
