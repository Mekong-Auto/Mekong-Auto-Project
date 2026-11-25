package com.mekong.sales;

import com.mekong.sales.mapper.BankLoanDossierMapper;
import com.mekong.sales.repository.BankLoanDossierRepository;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.BankLoanDossierService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import java.util.ArrayList;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurationPackage;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.condition.ConditionEvaluationReport;
import org.springframework.boot.autoconfigure.data.jpa.JpaRepositoriesAutoConfiguration;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class BankLoanDossierWiringTest {
    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(ServiceScan.class)
            .withBean(CurrentActorProvider.class, () -> mock(CurrentActorProvider.class))
            .withBean(BankLoanDossierMapper.class, BankLoanDossierMapper::new)
            .withPropertyValues("sales.features.bank-loan-dossiers-enabled=true");

    @Test
    void featureEnabledFailsAtStartupWhenRepositoryIsMissing() {
        runner.withBean(ContractRepository.class, () -> mock(ContractRepository.class))
                .withBean(EntityManager.class, () -> mock(EntityManager.class))
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(org.springframework.beans.factory.NoSuchBeanDefinitionException.class)
                            .hasStackTraceContaining(BankLoanDossierRepository.class.getName());
                });
    }

    @Test
    void serviceIsPresentWithRepositoriesRegisteredByDeferredJpaAutoConfiguration() {
        runner.withConfiguration(AutoConfigurations.of(JpaRepositoriesAutoConfiguration.class))
                .withBean(DataSource.class, () -> mock(DataSource.class))
                .withBean("entityManagerFactory", EntityManagerFactory.class, () -> mock(EntityManagerFactory.class))
                .withPropertyValues("spring.data.jpa.repositories.bootstrap-mode=lazy")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context.getBeanFactory().getBeanDefinition("bankLoanDossierRepository")
                            .getBeanClassName()).isEqualTo("org.springframework.data.jpa.repository.support.JpaRepositoryFactoryBean");
                    var decisions = ConditionEvaluationReport.get(context.getBeanFactory())
                            .getConditionAndOutcomesBySource().get(BankLoanDossierService.class.getName());
                    var conditionMessages = new ArrayList<String>();
                    if (decisions != null) {
                        decisions.forEach(decision -> conditionMessages.add(decision.getOutcome().getMessage()));
                    }
                    assertThat(context.getBeanNamesForType(BankLoanDossierService.class))
                            .as("service candidates after repository registration: %s", conditionMessages)
                            .hasSize(1);
                });
    }

    @TestConfiguration(proxyBeanMethods = false)
    @AutoConfigurationPackage(basePackages = "com.mekong.sales.repository")
    @ComponentScan(basePackageClasses = BankLoanDossierService.class, useDefaultFilters = false,
            includeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE, classes = BankLoanDossierService.class))
    static class ServiceScan {
    }
}
