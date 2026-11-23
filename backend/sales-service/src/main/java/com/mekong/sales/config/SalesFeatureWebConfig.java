package com.mekong.sales.config;

import com.mekong.sales.controller.ContractController;
import com.mekong.sales.controller.QuotationController;
import com.mekong.sales.controller.TestDriveController;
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
            ContractController.class, "P8\u2032");

    private final SalesFeatureProperties properties;

    public SalesFeatureWebConfig(SalesFeatureProperties properties) {
        this.properties = properties;
        if (properties.contractsEnabled()) {
            throw new IllegalStateException("Sales features awaiting schema v2 realignment must remain disabled");
        }
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                if (handler instanceof HandlerMethod method && !"OPTIONS".equals(request.getMethod())) {
                    String phase = REALIGNING.get(method.getBeanType());
                    boolean available = (method.getBeanType() == TestDriveController.class && properties.testDrivesEnabled())
                            || (method.getBeanType() == QuotationController.class && properties.quotationsEnabled());
                    if (phase != null && !available) throw new FeatureRealigningException(phase);
                }
                return true;
            }
        });
    }
}
