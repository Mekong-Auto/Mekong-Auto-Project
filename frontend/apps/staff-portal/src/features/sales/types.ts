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

export type TestDriveStatus = 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'COMPLETED';

export interface TestDriveDemoRecord {
	id: string;
	customerId: string;
	customerName: string;
	customerPhone: string;
	vehicle: string;
	date: string;
	time: string;
	durationMinutes: number;
	advisor: string;
	status: TestDriveStatus;
}
