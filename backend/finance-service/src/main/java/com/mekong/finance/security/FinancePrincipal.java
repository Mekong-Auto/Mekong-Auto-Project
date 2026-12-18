package com.mekong.finance.security;

import com.mekong.finance.domain.InvoiceSourceType;
import com.mekong.finance.exception.FinanceException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;

import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

public final class FinancePrincipal {

    private FinancePrincipal() {
    }

    public static UUID requireUserId(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated() || authentication.getName() == null) {
            throw new FinanceException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Yêu cầu xác thực hợp lệ.");
        }
        try {
            return UUID.fromString(authentication.getName());
        } catch (IllegalArgumentException ex) {
            throw new FinanceException(HttpStatus.UNAUTHORIZED, "INVALID_SUBJECT", "Định danh người dùng trong token không hợp lệ.");
        }
    }

    public static Set<String> extractRoles(Authentication authentication) {
        if (authentication == null) {
            return Set.of();
        }
        return authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.toSet());
    }

    public static void assertCanCreateSource(Authentication authentication, InvoiceSourceType sourceType) {
        Set<String> roles = extractRoles(authentication);
        if (roles.contains("ROLE_FINANCE_CASHIER")) {
            return;
        }
        boolean allowed = switch (sourceType) {
            case SERVICE_REPAIR -> roles.contains("ROLE_SERVICE_ADVISOR") || roles.contains("ROLE_FOREMAN_QC");
            case PARTS_RETAIL -> roles.contains("ROLE_WAREHOUSE_STAFF");
        };
        if (!allowed) {
            throw new FinanceException(HttpStatus.FORBIDDEN, "FORBIDDEN_SOURCE_ACCESS",
                    "Vai trò của bạn không được phép tạo hóa đơn cho nguồn " + sourceType + ".");
        }
    }

    public static void assertCanReadSource(Authentication authentication, String sourceTypeRaw) {
        Set<String> roles = extractRoles(authentication);
        if (roles.contains("ROLE_FINANCE_CASHIER") || roles.contains("ROLE_GENERAL_MANAGER")) {
            return;
        }
        if (InvoiceSourceType.SERVICE_REPAIR.name().equals(sourceTypeRaw)) {
            if (roles.contains("ROLE_SERVICE_ADVISOR") || roles.contains("ROLE_FOREMAN_QC")) {
                return;
            }
        } else if (InvoiceSourceType.PARTS_RETAIL.name().equals(sourceTypeRaw)) {
            if (roles.contains("ROLE_WAREHOUSE_STAFF")) {
                return;
            }
        }
        throw new FinanceException(HttpStatus.FORBIDDEN, "FORBIDDEN_SOURCE_ACCESS",
                "Vai trò của bạn không được phép tra cứu hóa đơn cho nguồn này.");
    }
}
