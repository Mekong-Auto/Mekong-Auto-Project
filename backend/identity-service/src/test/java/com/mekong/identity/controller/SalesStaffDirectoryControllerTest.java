package com.mekong.identity.controller;

import com.mekong.identity.entity.UserEntity;
import com.mekong.identity.dto.SalesStaffDirectoryItem;
import com.mekong.identity.repository.UserRepository;
import com.mekong.identity.service.JwtTokenService;
import com.nimbusds.jwt.JWTClaimsSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class SalesStaffDirectoryControllerTest {
    private final UserRepository users = mock(UserRepository.class);
    private final JwtTokenService tokens = mock(JwtTokenService.class);
    private final SalesStaffDirectoryController controller = new SalesStaffDirectoryController(users, tokens);

    @Test
    void returnsOnlyRepositorySelectedActiveSalesStaffToSalesActors() throws Exception {
        UUID userId = UUID.randomUUID();
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(UUID.randomUUID().toString())
                .claim("userType", "INTERNAL")
                .claim("roles", List.of("SALES_MANAGER"))
                .build();
        when(tokens.parseAndValidate("valid-token")).thenReturn(claims);
        UserEntity user = new UserEntity();
        user.setUserId(userId);
        user.setFullName("Sales Staff");
        when(users.findActiveInternalUsersWithRole("ROLE_CAR_SALES_STAFF")).thenReturn(List.of(user));

        Map<String, Object> response = controller.listActiveSalesStaff("Bearer valid-token");
        assertThat(response).containsKey("data");
        assertThat(response.get("data"))
                .isEqualTo(List.of(new SalesStaffDirectoryItem(userId, "Sales Staff")));
    }

    @Test
    void rejectsNonSalesActorAndMissingBearerToken() throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(UUID.randomUUID().toString())
                .claim("userType", "CUSTOMER")
                .claim("roles", List.of("CUSTOMER"))
                .build();
        when(tokens.parseAndValidate("customer-token")).thenReturn(claims);

        assertThatThrownBy(() -> controller.listActiveSalesStaff("Bearer customer-token"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        exception -> assertThat(exception.getStatusCode().value()).isEqualTo(403));
        assertThatThrownBy(() -> controller.listActiveSalesStaff("Basic token"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        exception -> assertThat(exception.getStatusCode().value()).isEqualTo(401));
        verifyNoInteractions(users);
    }
}
