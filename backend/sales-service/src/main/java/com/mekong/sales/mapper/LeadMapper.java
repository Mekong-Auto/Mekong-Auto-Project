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
        boolean converted = lead.getCustomerConvertedAt() != null && lead.getCustomerId() != null;
        Customer convertedCustomer = converted ? customer : null;
        var summary = convertedCustomer == null ? null : new LeadCustomerSummary(convertedCustomer.getCustomerId(),
                convertedCustomer.getFullName(), convertedCustomer.getPhone(), convertedCustomer.getEmail());
        String contactFullName = lead.getContactFullName() != null
                ? lead.getContactFullName()
                : (convertedCustomer != null ? convertedCustomer.getFullName() : null);
        String contactPhone = lead.getContactPhone() != null
                ? lead.getContactPhone()
                : (convertedCustomer != null ? convertedCustomer.getPhone() : null);
        String contactEmail = lead.getContactEmail() != null
                ? lead.getContactEmail()
                : (convertedCustomer != null ? convertedCustomer.getEmail() : null);
        String contactAddress = lead.getContactAddress() != null
                ? lead.getContactAddress()
                : (convertedCustomer != null ? convertedCustomer.getAddress() : null);
        return new LeadResponse(lead.getLeadId(), lead.getCustomerId(), summary, lead.getAssignedSalesStaffId(),
                lead.getInterestedModelId(), lead.getSource(), lead.getStatus(), lead.getAiScore(), lead.getAiClassification(),
                utc(lead.getLastContactDate()), utc(lead.getNextFollowUpDate()), utc(lead.getCreatedAt()), utc(lead.getUpdatedAt()),
                lead.getLeadCode(), lead.getBudgetMin(), lead.getBudgetMax(), lead.getPriority(), lead.getLostReason(),
                lead.getCreatedBy(), utc(lead.getCustomerConvertedAt()), lead.getCustomerConvertedBy(),
                contactFullName, contactPhone, contactEmail, contactAddress,
                lead.getAiScoringStatus(), lead.getAiModelVersion(), utc(lead.getAiScoredAt()));
    }
    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }
}
