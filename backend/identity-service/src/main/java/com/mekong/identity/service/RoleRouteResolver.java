package com.mekong.identity.service;

import java.util.List;
import java.util.Map;

public final class RoleRouteResolver {

    private static final Map<String, String> ROLE_DEFAULT_ROUTES = Map.ofEntries(
            Map.entry("SYSTEM_ADMIN", "/admin/system"),
            Map.entry("GENERAL_MANAGER", "/admin/executive"),
            Map.entry("SALES_MANAGER", "/admin/sales-manager"),
            Map.entry("CAR_SALES_STAFF", "/staff/sales/leads"),
            Map.entry("SERVICE_ADVISOR", "/staff/service/reception"),
            Map.entry("WARRANTY_SPECIALIST", "/staff/service/warranty"),
            Map.entry("FOREMAN_QC", "/staff/service/kanban"),
            Map.entry("TECHNICIAN", "/staff/service/tasks"),
            Map.entry("WAREHOUSE_STAFF", "/staff/parts/inventory"),
            Map.entry("VEHICLE_WAREHOUSE", "/staff/vehicle/vins"),
            Map.entry("FINANCE_CASHIER", "/staff/finance/queue"),
            Map.entry("CUSTOMER", "/customer/garage")
    );

    private RoleRouteResolver() {
    }

    public static String normalizeRoleCode(String roleCode) {
        if (roleCode == null) return "";
        return roleCode.startsWith("ROLE_") ? roleCode.substring(5) : roleCode;
    }

    public static String resolveDefaultRoute(List<String> roles) {
        if (roles == null || roles.isEmpty()) {
            return "/login";
        }
        for (String role : roles) {
            String route = ROLE_DEFAULT_ROUTES.get(normalizeRoleCode(role));
            if (route != null) {
                return route;
            }
        }
        return "/login";
    }
}
