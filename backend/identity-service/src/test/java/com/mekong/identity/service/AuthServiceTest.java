package com.mekong.identity.service;

import com.mekong.identity.dto.AuthenticationResult;
import com.mekong.identity.dto.LoginRequest;
import com.mekong.identity.dto.PortalType;
import com.mekong.identity.entity.RoleEntity;
import com.mekong.identity.entity.UserEntity;
import com.mekong.identity.repository.AuditLogRepository;
import com.mekong.identity.repository.RoleRepository;
import com.mekong.identity.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private AuditLogRepository auditLogRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private SecurityRateLimitService rateLimitService;
    @Mock
    private OtpService otpService;
    @Mock
    private JwtTokenService jwtTokenService;
    @Mock
    private RefreshTokenService refreshTokenService;
    @Mock
    private StringRedisTemplate redisTemplate;

    private PasswordPolicyService passwordPolicyService;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        passwordPolicyService = new PasswordPolicyService();
        authService = new AuthService(
                userRepository,
                roleRepository,
                auditLogRepository,
                passwordEncoder,
                passwordPolicyService,
                rateLimitService,
                otpService,
                jwtTokenService,
                refreshTokenService,
                redisTemplate
        );
    }

    @Test
    void internalLoginIssuesTokensForInternalAccount() {
        UserEntity user = user("INTERNAL", "ROLE_CAR_SALES_STAFF", true);
        when(userRepository.findByIdentifier("sales.staff01")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("MekongAuto@2026", user.getPasswordHash())).thenReturn(true);
        when(refreshTokenService.createSession(user.getUserId(), PortalType.INTERNAL, "127.0.0.1", "JUnit", false))
                .thenReturn(new RefreshTokenService.IssuedSession("sid-1", "raw-refresh-token", 604800L));
        when(jwtTokenService.generateAccessToken(
                eq(user.getUserId()),
                eq(user.getUsername()),
                eq(user.getFullName()),
                eq("INTERNAL"),
                eq(false),
                eq("sid-1"),
                anyList(),
                anyList()
        )).thenReturn("signed-access-token");
        when(jwtTokenService.getAccessTokenTtlSeconds()).thenReturn(900L);

        AuthenticationResult result = authService.login(
                new LoginRequest("sales.staff01", "MekongAuto@2026", false),
                PortalType.INTERNAL,
                "127.0.0.1",
                "JUnit"
        );

        assertThat(result.response().accessToken()).isEqualTo("signed-access-token");
        assertThat(result.refreshToken()).isEqualTo("raw-refresh-token");
        assertThat(result.response().user().defaultRoute()).isEqualTo("/staff/sales/leads");
        verify(rateLimitService).clearFailures("sales.staff01", "127.0.0.1");
        verify(auditLogRepository).save(any());
    }

    @Test
    void customerLoginRejectsInternalUserOnCustomerPortal() {
        UserEntity internalUser = user("INTERNAL", "ROLE_CAR_SALES_STAFF", true);
        when(userRepository.findByIdentifier("sales.staff01")).thenReturn(Optional.of(internalUser));
        when(passwordEncoder.matches("MekongAuto@2026", internalUser.getPasswordHash())).thenReturn(true);

        assertThatThrownBy(() -> authService.login(
                new LoginRequest("sales.staff01", "MekongAuto@2026", false),
                PortalType.CUSTOMER,
                "127.0.0.1",
                "JUnit"
        ))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(error -> assertThat(((ResponseStatusException) error).getStatusCode().value()).isEqualTo(403));
    }

    @Test
    void passwordPolicyRejectsWeakPasswordsAndAcceptsStrongOnes() {
        assertThatThrownBy(() -> passwordPolicyService.validate("Password123"))
                .isInstanceOf(ResponseStatusException.class);
        assertThatCode(() -> passwordPolicyService.validate("MekongAuto@2026!"))
                .doesNotThrowAnyException();
    }

    @Test
    void seedBcryptHashMatchesDefaultDemoPassword() {
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(12);
        assertThat(encoder.matches(
                "MekongAuto@2026",
                "$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we"
        )).isTrue();
    }

    private UserEntity user(String userType, String roleCode, boolean active) {
        RoleEntity role = new RoleEntity();
        role.setRoleCode(roleCode);

        UserEntity user = new UserEntity();
        user.setUserId(UUID.randomUUID());
        user.setUsername("sales.staff01");
        user.setFullName("Test User");
        user.setEmail("sales01@mekongauto.vn");
        user.setPhone("0901000104");
        user.setPasswordHash("$2a$12$hash");
        user.setUserType(userType);
        user.setActive(active);
        user.setMustChangePassword(false);
        user.setRoles(Set.of(role));
        return user;
    }
}
