package com.mekong.sales.mapper;

import com.mekong.sales.dto.request.CustomerFields;
import com.mekong.sales.dto.response.CustomerResponse;
import com.mekong.sales.entity.Customer;
import java.time.ZoneOffset;
import java.time.OffsetDateTime;
import java.util.Objects;
import org.springframework.stereotype.Component;

@Component
public class CustomerMapper {
    public boolean apply(CustomerFields request, Customer customer) {
        boolean changed = false;
        if (request.hasField("fullName") && !Objects.equals(customer.getFullName(), request.getFullName())) {
            customer.setFullName(request.getFullName());
            changed = true;
        }
        if (request.hasField("phone") && !Objects.equals(customer.getPhone(), request.getPhone())) {
            customer.setPhone(request.getPhone());
            changed = true;
        }
        if (request.hasField("email") && !Objects.equals(customer.getEmail(), request.getEmail())) {
            customer.setEmail(request.getEmail());
            changed = true;
        }
        if (request.hasField("identityNumber") && !Objects.equals(customer.getIdentityNumber(), request.getIdentityNumber())) {
            customer.setIdentityNumber(request.getIdentityNumber());
            changed = true;
        }
        if (request.hasField("address") && !Objects.equals(customer.getAddress(), request.getAddress())) {
            customer.setAddress(request.getAddress());
            changed = true;
        }
        if (request.hasField("preferredContactMethod") && customer.getPreferredContactMethod() != request.getPreferredContactMethod()) {
            customer.setPreferredContactMethod(request.getPreferredContactMethod());
            changed = true;
        }
        if (request.hasField("consentMarketing") && customer.isConsentMarketing() != request.isConsentMarketing()) {
            customer.setConsentMarketing(request.isConsentMarketing());
            changed = true;
        }
        return changed;
    }

    public CustomerResponse response(Customer customer) {
        return new CustomerResponse(customer.getCustomerId(), customer.getUserId(), customer.getSalesStaffId(), customer.getIdentityNumber(),
                customer.getFullName(), customer.getPhone(), customer.getEmail(), customer.getAddress(),
                customer.getPreferredContactMethod(), customer.isConsentMarketing(), utc(customer.getCreatedAt()), utc(customer.getUpdatedAt()));
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }
}
