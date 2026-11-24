import { useSyncExternalStore } from 'react';
import type { CustomerCrmDemoRecord, LeadPipelineDemoRecord } from '../types';
import { customersDemo } from './customers-demo';
import { leadsDemo } from './leads-demo';

export interface SalesDemoCrmState {
	leads: LeadPipelineDemoRecord[];
	customers: CustomerCrmDemoRecord[];
}

export type SaveCustomerResult =
	| { status: 'saved'; customer: CustomerCrmDemoRecord }
	| { status: 'duplicate'; customer: CustomerCrmDemoRecord };

export interface LeadConversionResult {
	customer: CustomerCrmDemoRecord;
	created: boolean;
}

let state: SalesDemoCrmState = {
	leads: [...leadsDemo],
	customers: [...customersDemo],
};
let customerSequence = 0;
const listeners = new Set<() => void>();

function publish(nextState: SalesDemoCrmState) {
	state = nextState;
	listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function getSalesDemoCrmState() {
	return state;
}

export function useSalesDemoCrmStore() {
	return useSyncExternalStore(subscribe, getSalesDemoCrmState, getSalesDemoCrmState);
}

export function normalizeDemoPhone(phone: string) {
	return phone.replace(/\D/g, '');
}

export function findCustomerByPhone(
	customers: CustomerCrmDemoRecord[],
	phone: string,
	excludeCustomerId?: string,
) {
	const normalizedPhone = normalizeDemoPhone(phone);
	if (!normalizedPhone) return undefined;
	return customers.find((customer) => customer.id !== excludeCustomerId
		&& normalizeDemoPhone(customer.phone) === normalizedPhone);
}

export function createDemoCustomerId() {
	customerSequence += 1;
	return `CUS-DEMO-${Date.now()}-${customerSequence}`;
}

export function resolveLeadCustomer(
	lead: LeadPipelineDemoRecord,
	customers: CustomerCrmDemoRecord[],
	idFactory: () => string = createDemoCustomerId,
): LeadConversionResult {
	if (lead.status === 'Đã chuyển đổi') {
		const linkedCustomer = customers.find((customer) => customer.id === lead.customerId);
		if (linkedCustomer) return { customer: linkLeadToCustomer(linkedCustomer, lead), created: false };
	}

	const matchedCustomer = findCustomerByPhone(customers, lead.customerPhone);
	if (matchedCustomer) return { customer: linkLeadToCustomer(matchedCustomer, lead), created: false };

	const latestActivity = lead.activities[0];
	const customer: CustomerCrmDemoRecord = {
		id: idFactory(),
		fullName: lead.customerName,
		phone: lead.customerPhone,
		email: lead.customerEmail,
		avatarTone: lead.avatarTone,
		acquisitionSource: lead.source,
		interestedVehicle: lead.interestedVehicle,
		assignedSalesperson: lead.assignedTo,
		sourceLeadIds: [lead.id],
		lastContactLabel: latestActivity?.at ?? 'Chưa liên hệ',
		lastContactAt: latestActivity?.at ?? '',
		interactions: lead.activities.map((activity) => ({ ...activity })),
	};

	return { customer, created: true };
}

function linkLeadToCustomer(customer: CustomerCrmDemoRecord, lead: LeadPipelineDemoRecord) {
	const interactionIds = new Set(customer.interactions.map((interaction) => interaction.id));
	const newInteractions = lead.activities.filter((activity) => !interactionIds.has(activity.id));
	return {
		...customer,
		sourceLeadIds: [...new Set([...(customer.sourceLeadIds ?? []), lead.id])],
		interactions: [...newInteractions.map((activity) => ({ ...activity })), ...customer.interactions],
	};
}

export function addDemoLead(lead: LeadPipelineDemoRecord) {
	publish({ ...state, leads: [lead, ...state.leads] });
}

export function updateDemoLeadStatus(leadId: string, status: string) {
	const leadExists = state.leads.some((lead) => lead.id === leadId);
	if (!leadExists) return false;
	publish({
		...state,
		leads: state.leads.map((lead) => lead.id === leadId ? { ...lead, status } : lead),
	});
	return true;
}

export function addDemoLeadActivity(leadId: string, description: string) {
	const now = new Date();
	const dateLabel = new Intl.DateTimeFormat('vi-VN').format(now);
	const timeLabel = new Intl.DateTimeFormat('vi-VN', {
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
	}).format(now);
	const lead = state.leads.find((item) => item.id === leadId);
	if (!lead) return false;
	const at = `${dateLabel} ${timeLabel}`;
	const activity = { id: `${leadId}-ACT-${now.getTime()}`, at, description };
	const linkedCustomer = lead.status === 'Đã chuyển đổi'
		? state.customers.find((customer) => customer.id === lead.customerId)
		: undefined;
	publish({
		...state,
		leads: state.leads.map((lead) => lead.id === leadId
			? {
				...lead,
				activities: [activity, ...lead.activities],
			}
			: lead),
		customers: linkedCustomer
			? state.customers.map((customer) => customer.id === linkedCustomer.id
				? {
					...customer,
					lastContactAt: at,
					lastContactLabel: at,
					interactions: [activity, ...customer.interactions],
				}
				: customer)
			: state.customers,
	});
	return true;
}

export function convertLeadToCustomer(leadId: string): LeadConversionResult | null {
	const lead = state.leads.find((item) => item.id === leadId);
	if (!lead) return null;

	const result = resolveLeadCustomer(lead, state.customers);
	publish({
		leads: state.leads.map((item) => item.id === leadId
			? { ...item, customerId: result.customer.id, status: 'Đã chuyển đổi' }
			: item),
		customers: result.created
			? [result.customer, ...state.customers]
			: state.customers.map((customer) => customer.id === result.customer.id ? result.customer : customer),
	});
	return result;
}

export function saveDemoCustomer(customer: CustomerCrmDemoRecord): SaveCustomerResult {
	const duplicate = findCustomerByPhone(state.customers, customer.phone, customer.id);
	if (duplicate) return { status: 'duplicate', customer: duplicate };

	const exists = state.customers.some((item) => item.id === customer.id);
	publish({
		...state,
		customers: exists
			? state.customers.map((item) => item.id === customer.id ? customer : item)
			: [customer, ...state.customers],
	});
	return { status: 'saved', customer };
}

export function addDemoCustomerInteraction(customerId: string, description: string) {
	const customer = state.customers.find((item) => item.id === customerId);
	if (!customer) return false;

	const now = new Date();
	const dateLabel = new Intl.DateTimeFormat('vi-VN').format(now);
	const timeLabel = new Intl.DateTimeFormat('vi-VN', {
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
	}).format(now);
	const at = `${dateLabel} ${timeLabel}`;
	publish({
		...state,
		customers: state.customers.map((item) => item.id === customerId
			? {
				...item,
				lastContactAt: at,
				lastContactLabel: at,
				interactions: [{ id: `${customerId}-ACT-${now.getTime()}`, at, description }, ...item.interactions],
			}
			: item),
	});
	return true;
}
