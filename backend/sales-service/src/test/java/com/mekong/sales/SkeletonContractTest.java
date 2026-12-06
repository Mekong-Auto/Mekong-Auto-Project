package com.mekong.sales;

import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.HealthService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class SkeletonContractTest {
    @Test
    void paginationUsesOneBasedPageAndExactPageCount() {
        assertThat(new PaginationMeta(1, 20, 21, 2).page()).isEqualTo(1);
        assertThat(new PaginationMeta(1, 20, 0, 0).totalPages()).isZero();
        assertThatThrownBy(() -> new PaginationMeta(0, 20, 21, 2)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new PaginationMeta(1, 0, 0, 0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new PaginationMeta(1, 20, 21, 1)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void healthDoesNotReportUpForUnexpectedDatabaseResult() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForObject("SELECT 1", Integer.class)).thenReturn(null);
        assertThatThrownBy(() -> new HealthService(jdbc).check()).isInstanceOf(DataAccessResourceFailureException.class);
    }

    @Test
    void currentActorRejectsAbsentAndAnonymousAuthentication() {
        SecurityContextHolder.clearContext();
        try {
            var actors = new CurrentActorProvider();
            assertThatThrownBy(actors::current).isInstanceOf(AuthenticationCredentialsNotFoundException.class);
            SecurityContextHolder.getContext().setAuthentication(new AnonymousAuthenticationToken("test", "anonymousUser",
                    AuthorityUtils.createAuthorityList("ROLE_ANONYMOUS")));
            assertThatThrownBy(actors::current).isInstanceOf(AuthenticationCredentialsNotFoundException.class);
        } finally { SecurityContextHolder.clearContext(); }
    }

    @Test
    void unsafeConfigurationAbortsContextBeforeOtherBeansAreCreated() {
        new ApplicationContextRunner().withUserConfiguration(SecurityConfig.class)
                .withPropertyValues("sales.security.dev-auth-enabled=true", "spring.profiles.active=dev",
                        "server.address=0.0.0.0")
                .run(context -> assertThat(context.getStartupFailure()).hasMessageContaining("Dev auth requires"));
        new ApplicationContextRunner().withUserConfiguration(SecurityConfig.class)
                .withPropertyValues("sales.security.dev-auth-enabled=false")
                .run(context -> assertThat(context.getStartupFailure()).hasMessageContaining("JWT mode requires"));
    }
}
