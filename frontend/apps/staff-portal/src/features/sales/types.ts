import type { Lead } from '@mekong/types';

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
