package com.mekong.workshop.config;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

public final class WorkshopCustomerIdentity {

    private static final String CUSTOMER_ID_AUTHORITY_PREFIX = "CUSTOMER_ID_";

    private WorkshopCustomerIdentity() {
    }

    public static UUID customerId(Authentication authentication) {
        boolean customer = authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_CUSTOMER".equals(authority.getAuthority()));
        if (!customer) {
            return null;
        }
        return authentication.getAuthorities().stream()
                .map(authority -> authority.getAuthority())
                .filter(authority -> authority.startsWith(CUSTOMER_ID_AUTHORITY_PREFIX))
                .map(authority -> authority.substring(CUSTOMER_ID_AUTHORITY_PREFIX.length()))
                .map(WorkshopCustomerIdentity::parseCustomerId)
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.FORBIDDEN, "Customer account is not linked to a vehicle owner"));
    }

    private static UUID parseCustomerId(String value) {
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Customer account is not linked to a vehicle owner", exception);
        }
    }
}
