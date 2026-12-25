package com.mekong.sales.config;

import com.mekong.sales.controller.ContractController;
import com.mekong.sales.controller.QuotationController;
import com.mekong.sales.controller.VehicleCatalogController;
import com.mekong.sales.controller.TestDriveController;
import com.mekong.sales.controller.RegistrationExpenseController;
import com.mekong.sales.controller.VinReservationController;
import com.mekong.sales.controller.BankLoanDossierController;
import com.mekong.sales.controller.VehicleHandoverController;
import com.mekong.sales.controller.FinanceConfirmationController;
import com.mekong.sales.controller.SalesAnalyticsController;
import com.mekong.sales.controller.CustomerMyTestDriveRequestController;
import com.mekong.sales.controller.CustomerProgressController;
import com.mekong.sales.controller.PromotionController;
import com.mekong.sales.controller.QuotationPromotionController;
import com.mekong.sales.controller.SalesTestDriveRequestController;
import com.mekong.sales.controller.TestDriveAppointmentLicenseImageController;
import com.mekong.sales.controller.TestDriveLicenseImageController;
import com.mekong.sales.exception.FeatureRealigningException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Map;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(SalesFeatureProperties.class)
public class SalesFeatureWebConfig implements WebMvcConfigurer {
    private static final Map<Class<?>, String> REALIGNING = Map.ofEntries(
            Map.entry(TestDriveController.class, "8.5b"),
            Map.entry(CustomerMyTestDriveRequestController.class, "8.5b"),
            Map.entry(SalesTestDriveRequestController.class, "8.5b"),
            Map.entry(QuotationController.class, "8.5c"),
            Map.entry(VehicleCatalogController.class, "8.5c"),
            Map.entry(VinReservationController.class, "P9a"),
            Map.entry(RegistrationExpenseController.class, "P11"),
            Map.entry(BankLoanDossierController.class, "P12"),
            Map.entry(VehicleHandoverController.class, "P13"),
            Map.entry(FinanceConfirmationController.class, "P14"),
            Map.entry(SalesAnalyticsController.class, "P15"),
            Map.entry(CustomerProgressController.class, "P15"),
            Map.entry(TestDriveLicenseImageController.class, "P21"),
            Map.entry(TestDriveAppointmentLicenseImageController.class, "P21"),
            Map.entry(PromotionController.class, "P24"),
            Map.entry(QuotationPromotionController.class, "P24"),
            Map.entry(ContractController.class, "P8\u2032"));

    private final SalesFeatureProperties properties;

    public SalesFeatureWebConfig(SalesFeatureProperties properties) {
        this.properties = properties;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                if (handler instanceof HandlerMethod method && !"OPTIONS".equals(request.getMethod())) {
                    String phase = REALIGNING.get(method.getBeanType());
                    boolean available = (method.getBeanType() == TestDriveController.class && properties.testDrivesEnabled())
                            || (method.getBeanType() == CustomerMyTestDriveRequestController.class && properties.testDrivesEnabled())
                            || (method.getBeanType() == SalesTestDriveRequestController.class && properties.testDrivesEnabled())
                            || (method.getBeanType() == QuotationController.class && properties.quotationsEnabled())
                            || (method.getBeanType() == VehicleCatalogController.class && properties.quotationsEnabled())
                            || (method.getBeanType() == VinReservationController.class && properties.vinReservationsEnabled())
                            || (method.getBeanType() == ContractController.class && properties.contractsEnabled())
                            || (method.getBeanType() == RegistrationExpenseController.class && properties.registrationExpensesEnabled())
                            || (method.getBeanType() == BankLoanDossierController.class && properties.bankLoanDossiersEnabled())
                            || (method.getBeanType() == VehicleHandoverController.class && properties.vehicleHandoversEnabled())
                            || (method.getBeanType() == FinanceConfirmationController.class && properties.financeConfirmationsEnabled())
                            || (method.getBeanType() == SalesAnalyticsController.class && properties.analyticsEnabled())
                            || (method.getBeanType() == CustomerProgressController.class && properties.customerProgressEnabled())
                            || (method.getBeanType() == TestDriveLicenseImageController.class
                                    && properties.testDrivesEnabled() && properties.licenseImageStorageEnabled())
                            || (method.getBeanType() == TestDriveAppointmentLicenseImageController.class
                                    && properties.testDrivesEnabled() && properties.licenseImageStorageEnabled())
                            || (method.getBeanType() == PromotionController.class && properties.promotionsEnabled())
                            || (method.getBeanType() == QuotationPromotionController.class
                                    && properties.quotationsEnabled() && properties.promotionsEnabled());
                    if (phase != null && !available) throw new FeatureRealigningException(phase);
                }
                return true;
            }
        });
    }
}
