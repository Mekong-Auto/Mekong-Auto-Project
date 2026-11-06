export type JobCardStatus =
  | 'INTAKE'
  | 'QUOTED'
  | 'CUSTOMER_APPROVED'
  | 'IN_PROGRESS'
  | 'QC_PENDING'
  | 'QC_PASSED'
  | 'PAYMENT_PENDING'
  | 'COMPLETED'
  | 'CLOSED';

export type JobTaskStatus = 'PENDING' | 'DISPATCHED' | 'IN_PROGRESS' | 'PAUSED' | 'FINISHED';

export interface ServiceAppointment {
  id: string;
  vin: string;
  customerId: string;
  appointmentDate: string;
  serviceType: string;
  status: string;
}

export interface JobCard {
  id: string;
  jobCardNumber: string;
  vin: string;
  customerId: string;
  status: JobCardStatus;
  intakeOdometer: number;
}

export interface JobTask {
  id: string;
  jobCardId: string;
  taskName: string;
  status: JobTaskStatus;
  technicianId?: string;
}
