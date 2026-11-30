package com.mekong.identity.service;

import com.mekong.identity.dto.AuthenticationResult;
import com.mekong.identity.dto.LoginRequest;
import com.mekong.identity.dto.PortalType;
import com.mekong.identity.entity.RoleEntity;
import com.mekong.identity.entity.UserEntity;
import com.mekong.identity.repository.AuditLogRepository;
import com.mekong.identity.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private AuditLogRepository auditLogRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private JwtTokenService jwtTokenService;
    @Mock
    private RefreshTokenService refreshTokenService;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(
                userRepository,
                auditLogRepository,
                passwordEncoder,
                jwtTokenService,
                refreshTokenService
        );
    }

    @Test
    void internalLoginIssuesTokensForInternalAccount() {
        UserEntity user = user("INTERNAL", "ROLE_CAR_SALES_STAFF");
        when(userRepository.findByUsernameOrEmail("sales.staff01")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("correct-password", user.getPasswordHash())).thenReturn(true);
        when(refreshTokenService.issue(user.getUserId(), PortalType.INTERNAL, "127.0.0.1", "JUnit"))
                .thenReturn("raw-refresh-token");
        when(jwtTokenService.generateAccessToken(
                eq(user.getUserId()),
                eq(user.getUsername()),
                eq(user.getFullName()),
                eq("INTERNAL"),
                eq(false),
                anyList(),
                anyList()
        )).thenReturn("signed-access-token");
        when(jwtTokenService.getAccessTokenTtlSeconds()).thenReturn(900L);

        AuthenticationResult result = authService.login(
                new LoginRequest("sales.staff01", "correct-password"),
                PortalType.INTERNAL,
                "127.0.0.1",
                "JUnit"
        );

        assertThat(result.response().accessToken()).isEqualTo("signed-access-token");
        assertThat(result.refreshToken()).isEqualTo("raw-refresh-token");
        assertThat(result.response().user().roles()).containsExactly("CAR_SALES_STAFF");
        verify(auditLogRepository).save(any());
    }

    @Test
    void internalLoginRejectsCustomerAccountAtBackendBoundary() {
        UserEntity customer = user("CUSTOMER", "ROLE_CUSTOMER");
        when(userRepository.findByUsernameOrEmail("customer@example.com")).thenReturn(Optional.of(customer));
        when(passwordEncoder.matches("correct-password", customer.getPasswordHash())).thenReturn(true);

        assertThatThrownBy(() -> authService.login(
                new LoginRequest("customer@example.com", "correct-password"),
                PortalType.INTERNAL,
                "127.0.0.1",
                "JUnit"
        ))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(error -> assertThat(((ResponseStatusException) error).getStatusCode().value()).isEqualTo(403));

        verify(refreshTokenService, never()).issue(any(), any(), any(), any());
    }

    private UserEntity user(String userType, String roleCode) {
        RoleEntity role = new RoleEntity();
        role.setRoleId((short) 1);
        role.setRoleCode(roleCode);
        role.setRoleName(roleCode);

        UserEntity user = new UserEntity();
        user.setUserId(UUID.randomUUID());
        user.setUsername("sales.staff01");
        user.setPasswordHash("bcrypt-hash");
        user.setFullName("Test User");
        user.setEmail("test@example.com");
        user.setPhone("0900000000");
        user.setUserType(userType);
        user.setActive(true);
        user.setRoles(Set.of(role));
        return user;
    }
}
