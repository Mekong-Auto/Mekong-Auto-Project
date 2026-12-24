import type { CreateLeadRequest } from './types';

export function leadCreateRequest(values: {
  fullName: string;
  phone: string;
  email: string;
  address: string;
  interestedModelId: number;
  source: CreateLeadRequest['source'];
  priority: CreateLeadRequest['priority'];
  budgetMin: number | null;
  budgetMax: number | null;
  assignedSalesStaffId?: string;
}): CreateLeadRequest {
  return {
    contactFullName: values.fullName.trim(),
    contactPhone: values.phone.replace(/\s/g, ''),
    contactEmail: values.email.trim(),
    contactAddress: values.address.trim(),
    interestedModelId: values.interestedModelId,
    source: values.source,
    priority: values.priority,
    ...(values.assignedSalesStaffId?.trim()
      ? { assignedSalesStaffId: values.assignedSalesStaffId.trim() }
      : {}),
    ...(values.budgetMin !== null ? { budgetMin: values.budgetMin } : {}),
    ...(values.budgetMax !== null ? { budgetMax: values.budgetMax } : {}),
  };
}
