package com.mekong.sales.config;

import com.mekong.sales.controller.ContractController;
import com.mekong.sales.controller.QuotationController;
import com.mekong.sales.controller.TestDriveController;
import com.mekong.sales.controller.RegistrationExpenseController;
import com.mekong.sales.controller.VinReservationController;
import com.mekong.sales.controller.BankLoanDossierController;
import com.mekong.sales.controller.VehicleHandoverController;
import com.mekong.sales.controller.FinanceConfirmationController;
import com.mekong.sales.controller.SalesAnalyticsController;
import com.mekong.sales.controller.CustomerProgressController;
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
    private static final Map<Class<?>, String> REALIGNING = Map.of(
            TestDriveController.class, "8.5b",
            QuotationController.class, "8.5c",
            VinReservationController.class, "P9a",
            RegistrationExpenseController.class, "P11",
            BankLoanDossierController.class, "P12",
            VehicleHandoverController.class, "P13",
            FinanceConfirmationController.class, "P14",
            SalesAnalyticsController.class, "P15",
            CustomerProgressController.class, "P15",
            ContractController.class, "P8\u2032");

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
                            || (method.getBeanType() == QuotationController.class && properties.quotationsEnabled())
                            || (method.getBeanType() == VinReservationController.class && properties.vinReservationsEnabled())
                            || (method.getBeanType() == ContractController.class && properties.contractsEnabled())
                            || (method.getBeanType() == RegistrationExpenseController.class && properties.registrationExpensesEnabled())
                            || (method.getBeanType() == BankLoanDossierController.class && properties.bankLoanDossiersEnabled())
                            || (method.getBeanType() == VehicleHandoverController.class && properties.vehicleHandoversEnabled())
                            || (method.getBeanType() == FinanceConfirmationController.class && properties.financeConfirmationsEnabled())
                            || (method.getBeanType() == SalesAnalyticsController.class && properties.analyticsEnabled())
                            || (method.getBeanType() == CustomerProgressController.class && properties.customerProgressEnabled());
                    if (phase != null && !available) throw new FeatureRealigningException(phase);
                }
                return true;
            }
        });
    }
}
