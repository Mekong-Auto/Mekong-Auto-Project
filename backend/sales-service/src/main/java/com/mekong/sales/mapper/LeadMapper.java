package com.mekong.sales.mapper;

import com.mekong.sales.dto.response.*;
import com.mekong.sales.entity.Customer;
import com.mekong.sales.entity.Lead;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.springframework.stereotype.Component;

@Component
public class LeadMapper {
    public LeadResponse response(Lead lead, Customer customer) {
        var summary = customer == null ? null : new LeadCustomerSummary(customer.getCustomerId(),
                customer.getFullName(), customer.getPhone(), customer.getEmail());
        String contactFullName = lead.getContactFullName() != null
                ? lead.getContactFullName()
                : (customer != null ? customer.getFullName() : null);
        String contactPhone = lead.getContactPhone() != null
                ? lead.getContactPhone()
                : (customer != null ? customer.getPhone() : null);
        String contactEmail = lead.getContactEmail() != null
                ? lead.getContactEmail()
                : (customer != null ? customer.getEmail() : null);
        return new LeadResponse(lead.getLeadId(), lead.getCustomerId(), summary, lead.getAssignedSalesStaffId(),
                lead.getInterestedModelId(), lead.getSource(), lead.getStatus(), lead.getAiScore(), lead.getAiClassification(),
                utc(lead.getLastContactDate()), utc(lead.getNextFollowUpDate()), utc(lead.getCreatedAt()), utc(lead.getUpdatedAt()),
                lead.getLeadCode(), lead.getBudgetMin(), lead.getBudgetMax(), lead.getPriority(), lead.getLostReason(),
                lead.getCreatedBy(), utc(lead.getCustomerConvertedAt()), lead.getCustomerConvertedBy(),
                contactFullName, contactPhone, contactEmail);
    }
    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }
}
