package com.mekong.common.security;

public final class RoleConstants {
    private RoleConstants() {}

    // 1. Cổng Khách hàng
    public static final String CUSTOMER = "ROLE_CUSTOMER";

    // 2. Cổng Nghiệp vụ Nội bộ Nhân viên
    public static final String CAR_SALES_STAFF = "ROLE_CAR_SALES_STAFF";
    public static final String SERVICE_ADVISOR = "ROLE_SERVICE_ADVISOR";
    public static final String FOREMAN_QC = "ROLE_FOREMAN_QC";
    public static final String TECHNICIAN = "ROLE_TECHNICIAN";
    public static final String WAREHOUSE_STAFF = "ROLE_WAREHOUSE_STAFF";
    public static final String VEHICLE_WAREHOUSE = "ROLE_VEHICLE_WAREHOUSE";
    public static final String FINANCE_CASHIER = "ROLE_FINANCE_CASHIER";

    // 3. Cổng Quản trị & Điều hành Cấp cao
    public static final String SYSTEM_ADMIN = "ROLE_SYSTEM_ADMIN";
    public static final String GENERAL_MANAGER = "ROLE_GENERAL_MANAGER";
    public static final String SALES_MANAGER = "ROLE_SALES_MANAGER";
}

