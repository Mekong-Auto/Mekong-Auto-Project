package com.mekong.identity.service;

import com.mekong.identity.dto.*;
import com.mekong.identity.entity.AuditLogEntity;
import com.mekong.identity.entity.PermissionEntity;
import com.mekong.identity.entity.RoleEntity;
import com.mekong.identity.entity.UserEntity;
import com.mekong.identity.repository.AuditLogRepository;
import com.mekong.identity.repository.CustomerProfileRepository;
import com.mekong.identity.repository.RoleRepository;
import com.mekong.identity.repository.UserRepository;
import com.nimbusds.jwt.JWTClaimsSet;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class AuthService {

    private static final String PENDING_VERIFY_PREFIX = "auth:pending_verify:";

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final AuditLogRepository auditLogRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final PasswordEncoder passwordEncoder;
    private final PasswordPolicyService passwordPolicyService;
    private final SecurityRateLimitService rateLimitService;
    private final OtpService otpService;
    private final EmailService emailService;
    private final JwtTokenService jwtTokenService;
    private final RefreshTokenService refreshTokenService;
    private final StringRedisTemplate redisTemplate;

    @Value("${identity.security.dev-otp-echo:false}")
    private boolean devOtpEcho;

    public AuthService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            AuditLogRepository auditLogRepository,
            CustomerProfileRepository customerProfileRepository,
            PasswordEncoder passwordEncoder,
            PasswordPolicyService passwordPolicyService,
            SecurityRateLimitService rateLimitService,
            OtpService otpService,
            EmailService emailService,
            JwtTokenService jwtTokenService,
            RefreshTokenService refreshTokenService,
            StringRedisTemplate redisTemplate
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.auditLogRepository = auditLogRepository;
        this.customerProfileRepository = customerProfileRepository;
        this.passwordEncoder = passwordEncoder;
        this.passwordPolicyService = passwordPolicyService;
        this.rateLimitService = rateLimitService;
        this.otpService = otpService;
        this.emailService = emailService;
        this.jwtTokenService = jwtTokenService;
        this.refreshTokenService = refreshTokenService;
        this.redisTemplate = redisTemplate;
    }

    @Transactional
    public Map<String, Object> registerCustomer(RegisterCustomerRequest request, String clientIp) {
        if (!Boolean.TRUE.equals(request.acceptedTerms())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Bạn cần đồng ý điều khoản và chính sách sử dụng");
        }
        if (!request.password().equals(request.confirmPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu xác nhận không khớp");
        }
        passwordPolicyService.validate(request.password());

        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        String normalizedPhone = CustomerPhoneNormalizer.normalize(request.phone());
        String fullName = request.fullName().trim().replaceAll("\\s+", " ");

        var existingProfile = customerProfileRepository.findByPhone(normalizedPhone);
        if (existingProfile.map(profile -> profile.getUserId() != null).orElse(false)
                || (existingProfile.isEmpty() && userRepository.existsByPhone(normalizedPhone))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Số điện thoại này đã được đăng ký");
        }
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email này đã được đăng ký");
        }

        RoleEntity customerRole = roleRepository.findByRoleCode("ROLE_CUSTOMER")
                .orElseThrow(() -> new IllegalStateException("Không tìm thấy vai trò ROLE_CUSTOMER trong hệ thống"));

        LocalDateTime now = LocalDateTime.now();
        UserEntity user = new UserEntity();
        UUID userId = existingProfile.map(com.mekong.identity.entity.CustomerProfile::getCustomerId)
                .orElseGet(UUID::randomUUID);
        user.setUserId(userId);
        user.setUsername(generateCustomerUsername(normalizedEmail));
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFullName(fullName);
        user.setEmail(normalizedEmail);
        user.setPhone(normalizedPhone);
        user.setDepartment(null);
        user.setUserType("CUSTOMER");
        user.setMustChangePassword(false);
        user.setActive(false); // Pending Verification cho đến khi xác minh OTP
        user.setCreatedAt(now);
        user.setUpdatedAt(now);
        user.setRoles(new HashSet<>(Set.of(customerRole)));
        userRepository.save(user);
        com.mekong.identity.entity.CustomerProfile profile = existingProfile.orElseGet(
                com.mekong.identity.entity.CustomerProfile::new);
        profile.setCustomerId(userId);
        profile.setUserId(userId);
        profile.setFullName(fullName);
        profile.setPhone(normalizedPhone);
        profile.setEmail(normalizedEmail);
        if (profile.getCreatedAt() == null) {
            profile.setCreatedAt(now);
        }
        profile.setUpdatedAt(now);
        customerProfileRepository.save(profile);

        redisTemplate.opsForValue().set(PENDING_VERIFY_PREFIX + user.getUserId(), "1", Duration.ofHours(24));
        String otp = otpService.issueOtp(user.getUserId(), OtpService.Purpose.REGISTER_VERIFY);
        emailService.sendRegistrationOtp(normalizedEmail, fullName, otp);
        recordAudit(user.getUserId(), "INSERT", "users", user.getUserId().toString(), clientIp);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("email", normalizedEmail);
        payload.put("phone", normalizedPhone);
        payload.put("status", "PENDING_VERIFICATION");
        if (devOtpEcho) {
            payload.put("devOtp", otp);
        }
        return payload;
    }

    @Transactional
    public void verifyCustomerOtp(VerifyOtpRequest request, String clientIp) {
        UserEntity user = userRepository.findByIdentifier(request.identifier().trim())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Thông tin xác minh không hợp lệ"));

        if (!"CUSTOMER".equals(user.getUserType())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Chỉ hỗ trợ xác minh tài khoản khách hàng");
        }
        if (user.isActive()) {
            return;
        }
        boolean pending = Boolean.TRUE.equals(redisTemplate.hasKey(PENDING_VERIFY_PREFIX + user.getUserId()));
        if (!pending) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tài khoản không ở trạng thái chờ xác minh OTP");
        }

        otpService.verifyAndConsume(user.getUserId(), OtpService.Purpose.REGISTER_VERIFY, request.otp());
        user.setActive(true);
        userRepository.save(user);
        redisTemplate.delete(PENDING_VERIFY_PREFIX + user.getUserId());
        recordAudit(user.getUserId(), "UPDATE", "users", user.getUserId().toString(), clientIp);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> resendCustomerOtp(String identifier) {
        Map<String, Object> payload = new LinkedHashMap<>();
        Optional<UserEntity> found = userRepository.findByIdentifier(identifier == null ? "" : identifier.trim());
        if (found.isPresent()
                && "CUSTOMER".equals(found.get().getUserType())
                && !found.get().isActive()
                && Boolean.TRUE.equals(redisTemplate.hasKey(PENDING_VERIFY_PREFIX + found.get().getUserId()))) {
            UserEntity user = found.get();
            String otp = otpService.issueOtp(user.getUserId(), OtpService.Purpose.REGISTER_VERIFY);
            emailService.sendRegistrationOtp(user.getEmail(), user.getFullName(), otp);
            if (devOtpEcho) {
                payload.put("devOtp", otp);
            }
        }
        payload.put("sent", true);
        return payload;
    }

    @Transactional
    public AuthenticationResult login(
            LoginRequest request,
            PortalType portalType,
            String clientIp,
            String userAgent
    ) {
        String identifier = request.identifier().trim();
        rateLimitService.checkAllowed(identifier, clientIp);

        Optional<UserEntity> userOpt = userRepository.findByIdentifier(identifier);
        if (userOpt.isEmpty() || !passwordEncoder.matches(request.password(), userOpt.get().getPasswordHash())) {
            rateLimitService.recordFailure(identifier, clientIp);
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Thông tin đăng nhập không chính xác hoặc tài khoản không thể đăng nhập"
            );
        }

        UserEntity user = userOpt.get();
        if (!user.isActive()) {
            boolean pending = Boolean.TRUE.equals(redisTemplate.hasKey(PENDING_VERIFY_PREFIX + user.getUserId()));
            if (pending) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tài khoản chưa hoàn tất xác minh OTP");
            }
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tài khoản đã bị khóa hoặc ngừng kích hoạt");
        }

        assertPortal(user, portalType);
        rateLimitService.clearFailures(identifier, clientIp);
        user.setLastLoginAt(LocalDateTime.now());
        userRepository.save(user);

        RefreshTokenService.IssuedSession session = refreshTokenService.createSession(
                user.getUserId(),
                portalType,
                clientIp,
                userAgent,
                request.isRememberMe()
        );
        recordAudit(user.getUserId(), "LOGIN", "users", user.getUserId().toString(), clientIp);
        return new AuthenticationResult(
                buildAuthResponse(user, session.sessionId(), session.rawRefreshToken()),
                session.rawRefreshToken(),
                portalType,
                session.ttlSeconds()
        );
    }

    @Transactional(readOnly = true)
    public AuthenticationResult refresh(String refreshToken, PortalType portalType) {
        RefreshTokenService.RotatedSession rotated = refreshTokenService.rotate(refreshToken, portalType);
        UserEntity user = userRepository.findById(rotated.userId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Người dùng không tồn tại"));
        if (!user.isActive()) {
            refreshTokenService.revokeAllSessions(user.getUserId());
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tài khoản đã bị vô hiệu hóa");
        }
        assertPortal(user, portalType);
        return new AuthenticationResult(
                buildAuthResponse(user, rotated.sessionId(), rotated.rawRefreshToken()),
                rotated.rawRefreshToken(),
                portalType,
                rotated.ttlSeconds()
        );
    }

    @Transactional(readOnly = true)
    public UserSummaryDto getCurrentUser(String bearerToken) {
        JWTClaimsSet claims = jwtTokenService.parseAndValidate(extractToken(bearerToken));
        UserEntity user = userRepository.findById(UUID.fromString(claims.getSubject()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Người dùng không tồn tại"));
        if (!user.isActive()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tài khoản đã bị vô hiệu hóa");
        }
        return toUserSummary(user);
    }

    public void logout(String bearerToken, String refreshToken, String clientIp) {
        UUID userId = null;
        if (bearerToken != null && bearerToken.startsWith("Bearer ")) {
            String raw = bearerToken.substring(7).trim();
            jwtTokenService.blacklistAccessToken(raw);
            try {
                JWTClaimsSet claims = jwtTokenService.parseAndValidate(raw);
                userId = UUID.fromString(claims.getSubject());
                Object sid = claims.getClaim("sid");
                if (sid != null) {
                    refreshTokenService.revokeSession(userId, sid.toString());
                }
            } catch (Exception ignored) {
                // Bỏ qua nếu access token đã hết hạn
            }
        }
        refreshTokenService.revokeByRefreshToken(refreshToken);
        if (userId != null) {
            recordAudit(userId, "UPDATE", "user_sessions", userId.toString(), clientIp);
        }
    }

    @Transactional
    public Map<String, Object> forgotCustomerPassword(ForgotPasswordRequest request) {
        Map<String, Object> payload = new LinkedHashMap<>();
        Optional<UserEntity> found = userRepository.findByIdentifier(request.identifier().trim());
        if (found.isPresent() && "CUSTOMER".equals(found.get().getUserType()) && found.get().isActive()) {
            UserEntity user = found.get();
            String otp = otpService.issueOtp(user.getUserId(), OtpService.Purpose.PASSWORD_RESET);
            emailService.sendPasswordResetOtp(user.getEmail(), user.getFullName(), otp);
            if (devOtpEcho) {
                payload.put("devOtp", otp);
            }
        }
        payload.put("sent", true);
        return payload;
    }

    @Transactional
    public void resetCustomerPassword(ResetPasswordRequest request, String clientIp) {
        if (!request.newPassword().equals(request.confirmPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu xác nhận không khớp");
        }
        passwordPolicyService.validate(request.newPassword());

        UserEntity user = userRepository.findByIdentifier(request.identifier().trim())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã OTP không hợp lệ hoặc đã hết hạn"));

        if (!"CUSTOMER".equals(user.getUserType()) || !user.isActive()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã OTP không hợp lệ hoặc đã hết hạn");
        }

        otpService.verifyAndConsume(user.getUserId(), OtpService.Purpose.PASSWORD_RESET, request.otp());
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu mới không được trùng mật khẩu cũ");
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setMustChangePassword(false);
        userRepository.save(user);

        refreshTokenService.revokeAllSessions(user.getUserId());
        recordAudit(user.getUserId(), "UPDATE", "users", user.getUserId().toString(), clientIp);
    }

    @Transactional
    public void changePassword(
            String bearerToken,
            ChangePasswordRequest request,
            PortalType portalType,
            String clientIp
    ) {
        JWTClaimsSet claims = jwtTokenService.parseAndValidate(extractToken(bearerToken));
        UUID userId = UUID.fromString(claims.getSubject());
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Người dùng không tồn tại"));

        if (!user.isActive()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tài khoản đã bị vô hiệu hóa");
        }
        assertPortal(user, portalType);

        if (request.confirmPassword() != null && !request.newPassword().equals(request.confirmPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu xác nhận không khớp");
        }
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu hiện tại không chính xác");
        }
        if (request.currentPassword().equals(request.newPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu mới không được trùng mật khẩu hiện tại");
        }
        passwordPolicyService.validate(request.newPassword());

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setMustChangePassword(false);
        userRepository.save(user);

        jwtTokenService.blacklistAccessToken(extractToken(bearerToken));
        refreshTokenService.revokeAllSessions(userId);
        recordAudit(userId, "UPDATE", "users", userId.toString(), clientIp);
    }

    public List<SessionDto> listSessions(String bearerToken) {
        JWTClaimsSet claims = jwtTokenService.parseAndValidate(extractToken(bearerToken));
        UUID userId = UUID.fromString(claims.getSubject());
        String currentSid = claims.getClaim("sid") != null ? claims.getClaim("sid").toString() : "";
        return refreshTokenService.listSessions(userId, currentSid);
    }

    public void revokeSession(String bearerToken, String sessionId) {
        JWTClaimsSet claims = jwtTokenService.parseAndValidate(extractToken(bearerToken));
        UUID userId = UUID.fromString(claims.getSubject());
        refreshTokenService.revokeSession(userId, sessionId);
    }

    public void logoutAll(String bearerToken, String clientIp) {
        String token = extractToken(bearerToken);
        JWTClaimsSet claims = jwtTokenService.parseAndValidate(token);
        UUID userId = UUID.fromString(claims.getSubject());
        jwtTokenService.blacklistAccessToken(token);
        refreshTokenService.revokeAllSessions(userId);
        recordAudit(userId, "UPDATE", "user_sessions", userId.toString(), clientIp);
    }

    private void assertPortal(UserEntity user, PortalType portalType) {
        boolean isCustomer = "CUSTOMER".equals(user.getUserType())
                || user.getRoles().stream().anyMatch(r -> "ROLE_CUSTOMER".equals(r.getRoleCode()));
        if (portalType == PortalType.CUSTOMER && !isCustomer) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tài khoản này không thuộc Cổng Khách hàng");
        }
        if (portalType == PortalType.INTERNAL && isCustomer) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tài khoản này không thuộc Cổng Nội bộ");
        }
    }

    private AuthResponse buildAuthResponse(UserEntity user, String sessionId, String refreshToken) {
        UserSummaryDto summary = toUserSummary(user);
        String accessToken = jwtTokenService.generateAccessToken(
                summary.id(),
                summary.username(),
                summary.displayName(),
                summary.userType(),
                summary.mustChangePassword(),
                sessionId,
                summary.roles(),
                summary.permissions()
        );
        return new AuthResponse(
                accessToken,
                refreshToken,
                "Bearer",
                jwtTokenService.getAccessTokenTtlSeconds(),
                summary
        );
    }

    private UserSummaryDto toUserSummary(UserEntity user) {
        List<String> roles = user.getRoles().stream()
                .map(r -> RoleRouteResolver.normalizeRoleCode(r.getRoleCode()))
                .distinct()
                .sorted()
                .toList();

        List<String> permissions = user.getRoles().stream()
                .flatMap(r -> r.getPermissions().stream())
                .map(PermissionEntity::getPermissionCode)
                .distinct()
                .sorted()
                .toList();

        return new UserSummaryDto(
                user.getUserId(),
                user.getUsername(),
                user.getFullName(),
                user.getEmail(),
                user.getPhone(),
                user.getDepartment(),
                user.getUserType(),
                user.isMustChangePassword(),
                roles,
                permissions,
                RoleRouteResolver.resolveDefaultRoute(roles)
        );
    }

    private void recordAudit(UUID userId, String action, String entityName, String entityId, String clientIp) {
        AuditLogEntity log = new AuditLogEntity();
        log.setUserId(userId);
        log.setAction(action);
        log.setEntityName(entityName);
        log.setEntityId(entityId);
        log.setIpAddress(clientIp != null && clientIp.length() <= 45 ? clientIp : "unknown");
        log.setCreatedAt(LocalDateTime.now());
        auditLogRepository.save(log);
    }

    private String generateCustomerUsername(String email) {
        String local = email.split("@", 2)[0].replaceAll("[^a-zA-Z0-9._-]", "");
        if (local.isBlank()) local = "customer";
        String base = "kh." + (local.length() > 40 ? local.substring(0, 40) : local);
        if (!userRepository.existsByUsernameIgnoreCase(base)) {
            return base;
        }
        return base + "." + UUID.randomUUID().toString().substring(0, 6);
    }

    private String extractToken(String bearerToken) {
        if (bearerToken == null || !bearerToken.startsWith("Bearer ")) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Thiếu token xác thực");
        }
        return bearerToken.substring(7).trim();
    }
}
