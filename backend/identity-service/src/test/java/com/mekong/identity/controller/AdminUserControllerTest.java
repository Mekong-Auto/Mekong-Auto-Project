package com.mekong.identity.controller;

import com.mekong.identity.service.AdminUserService;
import com.mekong.identity.service.JwtTokenService;
import com.nimbusds.jwt.JWTClaimsSet;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminUserControllerTest {

    @Mock
    private AdminUserService adminUserService;
    @Mock
    private JwtTokenService jwtTokenService;

    private AdminUserController controller;

    @BeforeEach
    void setUp() {
        controller = new AdminUserController(adminUserService, jwtTokenService);
    }

    @Test
    void rejectsMissingAuthorizationWith401() {
        assertThatThrownBy(() -> controller.listRoles(null))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(e -> assertThat(((ResponseStatusException) e).getStatusCode().value()).isEqualTo(401));
    }

    @Test
    void rejectsNonSystemAdminRoleWith403() {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(UUID.randomUUID().toString())
                .claim("roles", List.of("ROLE_CAR_SALES_STAFF"))
                .build();
        when(jwtTokenService.parseAndValidate("staff-token")).thenReturn(claims);

        assertThatThrownBy(() -> controller.listRoles("Bearer staff-token"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(e -> assertThat(((ResponseStatusException) e).getStatusCode().value()).isEqualTo(403));
    }

    @Test
    void allowsSystemAdminToListRoles() {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(UUID.randomUUID().toString())
                .claim("roles", List.of("ROLE_SYSTEM_ADMIN"))
                .build();
        when(jwtTokenService.parseAndValidate("admin-token")).thenReturn(claims);
        when(adminUserService.listRoles()).thenReturn(List.of());

        var response = controller.listRoles("Bearer admin-token");
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody()).isEqualTo(Map.of("data", List.of()));
    }
}
