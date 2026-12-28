package com.mekong.identity.service;

import com.mekong.identity.dto.AuthenticationResult;
import com.mekong.identity.dto.LoginRequest;
import com.mekong.identity.dto.PortalType;
import com.mekong.identity.dto.RegisterCustomerRequest;
import com.mekong.identity.dto.VerifyOtpRequest;
import com.mekong.identity.entity.CustomerProfile;
import com.mekong.identity.entity.RoleEntity;
import com.mekong.identity.entity.UserEntity;
import com.mekong.identity.repository.AuditLogRepository;
import com.mekong.identity.repository.CustomerProfileRepository;
import com.mekong.identity.repository.RoleRepository;
import com.mekong.identity.repository.UserRepository;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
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
    private CustomerProfileRepository customerProfileRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private SecurityRateLimitService rateLimitService;
    @Mock
    private OtpService otpService;
    @Mock
    private EmailService emailService;
    @Mock
    private JwtTokenService jwtTokenService;
    @Mock
    private RefreshTokenService refreshTokenService;
    @Mock
    private StringRedisTemplate redisTemplate;
    @Mock
    private ValueOperations<String, String> valueOperations;

    private PasswordPolicyService passwordPolicyService;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        passwordPolicyService = new PasswordPolicyService();
        authService = new AuthService(
                userRepository,
                roleRepository,
                auditLogRepository,
                customerProfileRepository,
                passwordEncoder,
                passwordPolicyService,
                rateLimitService,
                otpService,
                emailService,
                jwtTokenService,
                refreshTokenService,
                redisTemplate
        );
        lenient().when(redisTemplate.opsForValue()).thenReturn(valueOperations);
    }

    @Test
    void portalRegistrationLinksExistingCounterCustomerId() {
        UUID customerId = UUID.randomUUID();
        CustomerProfile profile = new CustomerProfile();
        profile.setCustomerId(customerId);
        profile.setFullName("Counter Customer");
        profile.setPhone("0912345678");
        when(customerProfileRepository.findByPhone("0912345678")).thenReturn(Optional.of(profile));
        when(userRepository.existsByEmailIgnoreCase("person@example.com")).thenReturn(false);
        when(userRepository.existsByUsernameIgnoreCase(anyString())).thenReturn(false);
        RoleEntity customerRole = new RoleEntity();
        customerRole.setRoleCode("ROLE_CUSTOMER");
        when(roleRepository.findByRoleCode("ROLE_CUSTOMER")).thenReturn(Optional.of(customerRole));
        when(passwordEncoder.encode("Strong@Pass2026")).thenReturn("encoded");
        when(otpService.issueOtp(eq(customerId), eq(OtpService.Purpose.REGISTER_VERIFY)))
                .thenReturn("123456");

        authService.registerCustomer(new RegisterCustomerRequest(
                "Portal Customer", "person@example.com", "+84 912 345 678",
                "Strong@Pass2026", "Strong@Pass2026", true), "127.0.0.1");

        verify(userRepository).save(argThat(user -> customerId.equals(user.getUserId())
                && "0912345678".equals(user.getPhone())));
        verify(customerProfileRepository).save(argThat(saved -> customerId.equals(saved.getCustomerId())
                && customerId.equals(saved.getUserId())));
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
        assertThat(RoleRouteResolver.resolveDefaultRoute(List.of("ROLE_WARRANTY_SPECIALIST")))
                .isEqualTo("/staff/service/warranty");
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

    @Test
    void lockedCustomerCannotResendOrVerifyOtpWithoutPendingKey() {
        UserEntity lockedCustomer = user("CUSTOMER", "ROLE_CUSTOMER", false);
        when(userRepository.findByIdentifier("kh.locked@mekongauto.vn")).thenReturn(Optional.of(lockedCustomer));
        when(redisTemplate.hasKey("auth:pending_verify:" + lockedCustomer.getUserId())).thenReturn(false);

        Map<String, Object> resendResp = authService.resendCustomerOtp("kh.locked@mekongauto.vn");
        assertThat(resendResp).containsEntry("sent", true);
        assertThat(resendResp).doesNotContainKey("devOtp");
        verify(otpService, never()).issueOtp(any(), any());

        assertThatThrownBy(() -> authService.verifyCustomerOtp(
                new VerifyOtpRequest("kh.locked@mekongauto.vn", "123456"),
                "127.0.0.1"
        ))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(err -> assertThat(((ResponseStatusException) err).getStatusCode().value()).isEqualTo(403));
        verify(userRepository, never()).save(any());
    }

    @Test
    @SuppressWarnings("unchecked")
    void blacklistAccessTokenIgnoresForgedSignatureAndCapsTtl() throws Exception {
        StringRedisTemplate mockRedis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> valueOps = mock(ValueOperations.class);
        lenient().when(mockRedis.opsForValue()).thenReturn(valueOps);

        JwtTokenService tokenService = new JwtTokenService(mockRedis);
        ReflectionTestUtils.setField(tokenService, "keyId", "test-key");
        ReflectionTestUtils.setField(tokenService, "accessTokenTtlSeconds", 900L);
        ReflectionTestUtils.setField(tokenService, "issuer", "http://identity-service:8081");
        tokenService.initKeys();

        // 1. Forged JWT signed by attacker's own RSA key with exp in 2099 must be ignored
        RSAKey attackerKey = new RSAKeyGenerator(2048).keyID("attacker").algorithm(JWSAlgorithm.RS256).generate();
        SignedJWT forged = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("attacker").build(),
                new JWTClaimsSet.Builder()
                        .jwtID("forged-jti-2099")
                        .expirationTime(Date.from(Instant.parse("2099-01-01T00:00:00Z")))
                        .build()
        );
        forged.sign(new RSASSASigner(attackerKey));
        tokenService.blacklistAccessToken(forged.serialize());
        verify(valueOps, never()).set(eq("auth:blacklist:forged-jti-2099"), anyString(), any(Duration.class));

        // 2. Valid JWT issued by JwtTokenService gets blacklisted with TTL <= accessTokenTtlSeconds
        String validToken = tokenService.generateAccessToken(
                UUID.randomUUID(), "sales.staff01", "Staff", "INTERNAL", false, "sid-1",
                List.of("ROLE_CAR_SALES_STAFF"), List.of("SALES_LEAD_MANAGE")
        );
        tokenService.blacklistAccessToken(validToken);
        verify(valueOps).set(startsWith("auth:blacklist:"), eq("1"), argThat(ttl ->
                ttl.toMillis() > 0 && ttl.toMillis() <= Duration.ofSeconds(900).toMillis()
        ));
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
