import { describe, expect, it } from 'vitest';
import type { LeadPipelineDemoRecord } from '../types';
import { findCustomerByPhone, resolveLeadCustomer } from './sales-demo-store';

const lead: LeadPipelineDemoRecord = {
	id: 'LD-DEMO-1',
	customerId: '',
	customerName: 'Nguyễn Minh Anh',
	customerPhone: '0901 234 567',
	customerEmail: 'minhanh@example.test',
	interestedVehicle: 'Toyota Camry',
	assignedTo: 'Chưa phân công',
	receivedOn: '10/11/2026',
	source: 'Website',
	status: 'Mới',
	avatarTone: 'blue',
	activities: [{ id: 'ACT-1', at: '10/11/2026 09:30', description: 'Lead mới tạo' }],
};

describe('sales demo lead conversion', () => {
	it('reuses a customer when phone formatting differs', () => {
		const existingCustomer = resolveLeadCustomer(lead, [], () => 'CUS-1').customer;
		const matched = findCustomerByPhone([existingCustomer], '(0901) 234-567');

		expect(matched).toBe(existingCustomer);
	});

	it('does not create another customer when converting the same lead again', () => {
		const first = resolveLeadCustomer(lead, [], () => 'CUS-1');
		const convertedLead = { ...lead, customerId: first.customer.id, status: 'Đã chuyển đổi' };
		const second = resolveLeadCustomer(convertedLead, [first.customer], () => 'CUS-2');

		expect(first.created).toBe(true);
		expect(second.created).toBe(false);
		expect(second.customer.id).toBe(first.customer.id);
		expect(second.customer.sourceLeadIds).toEqual([lead.id]);
		expect(second.customer.interactions).toHaveLength(1);
	});

	it('links a lead to an existing customer with a matching normalized phone', () => {
		const existingCustomer = resolveLeadCustomer(lead, [], () => 'CUS-1').customer;
		const leadWithSamePhone = { ...lead, id: 'LD-DEMO-2', customerPhone: '0901234567' };
		const result = resolveLeadCustomer(leadWithSamePhone, [existingCustomer], () => 'CUS-2');

		expect(result.created).toBe(false);
		expect(result.customer.id).toBe(existingCustomer.id);
		expect(result.customer.sourceLeadIds).toEqual([lead.id, leadWithSamePhone.id]);
	});
});
