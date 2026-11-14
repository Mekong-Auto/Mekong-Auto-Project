import type { Customer, Lead } from '@mekong/types';

export interface LeadPipelineDemoRecord extends Lead {
	customerName: string;
	customerPhone: string;
	customerEmail?: string;
	interestedVehicle: string;
	assignedTo: string;
	receivedOn: string;
	avatarTone: 'blue' | 'green' | 'orange' | 'violet' | 'rose' | 'teal';
	vehicleImage?: string;
	activities: Array<{
		id: string;
		at: string;
		description: string;
	}>;
}

export interface CustomerCrmDemoRecord extends Customer {
	avatarTone: 'blue' | 'green' | 'orange' | 'violet' | 'rose' | 'teal';
	acquisitionSource: string;
	interestedVehicle: string;
	assignedSalesperson: string;
	address?: string;
	sourceLeadIds?: string[];
	lastContactLabel: string;
	lastContactAt: string;
	interactions: Array<{
		id: string;
		at: string;
		description: string;
	}>;
}

export type TestDriveStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';

export interface TestDriveDemoRecord {
	id: string;
	leadId: string;
	customerId: string;
	customerName: string;
	customerPhone: string;
	vehicle: string;
	date: string;
	time: string;
	durationMinutes: number;
	advisor: string;
	status: TestDriveStatus;
	feedbackNotes?: string;
}
