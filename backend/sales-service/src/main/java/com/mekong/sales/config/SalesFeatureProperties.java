package com.mekong.sales.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "sales.features")
public record SalesFeatureProperties(boolean testDrivesEnabled, boolean quotationsEnabled, boolean contractsEnabled,
        boolean vinReservationsEnabled, boolean registrationExpensesEnabled, boolean bankLoanDossiersEnabled,
        boolean vehicleHandoversEnabled, boolean financeConfirmationsEnabled,
        boolean analyticsEnabled, boolean customerProgressEnabled,
        boolean licenseImageStorageEnabled, boolean promotionsEnabled) { }
