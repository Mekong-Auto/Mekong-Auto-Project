package com.mekong.identity.service;

import com.mekong.identity.dto.AuthResponse;
import com.mekong.identity.dto.AuthenticationResult;
import com.mekong.identity.dto.ChangePasswordRequest;
import com.mekong.identity.dto.LoginRequest;
import com.mekong.identity.dto.PortalType;
import com.mekong.identity.dto.UserSummaryDto;
import com.mekong.identity.entity.AuditLogEntity;
import com.mekong.identity.entity.PermissionEntity;
import com.mekong.identity.entity.UserEntity;
import com.mekong.identity.repository.AuditLogRepository;
import com.mekong.identity.repository.UserRepository;
import com.nimbusds.jwt.JWTClaimsSet;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final AuditLogRepository auditLogRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService jwtTokenService;
    private final RefreshTokenService refreshTokenService;

    public AuthService(
            UserRepository userRepository,
            AuditLogRepository auditLogRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenService jwtTokenService,
            RefreshTokenService refreshTokenService
    ) {
        this.userRepository = userRepository;
        this.auditLogRepository = auditLogRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenService = jwtTokenService;
        this.refreshTokenService = refreshTokenService;
    }

    @Transactional
    public AuthenticationResult login(
            LoginRequest request,
            PortalType portalType,
            String clientIp,
            String userAgent
    ) {
        UserEntity user = userRepository.findByUsernameOrEmail(request.identifier().trim())
                .orElseThrow(this::invalidCredentials);

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw invalidCredentials();
        }
        assertActive(user);
        assertPortal(user, portalType);

        user.setLastLoginAt(LocalDateTime.now());
        userRepository.save(user);
        recordAudit(user.getUserId(), "LOGIN", clientIp);
        return issueAuthentication(user, portalType, clientIp, userAgent);
    }

    @Transactional
    public AuthenticationResult refresh(
            String refreshToken,
            PortalType portalType,
            String clientIp,
            String userAgent
    ) {
        RefreshTokenService.RotatedRefreshToken rotated = refreshTokenService.rotate(
                refreshToken,
                portalType,
                clientIp,
                userAgent
        );
        UserEntity user = userRepository.findById(rotated.userId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Người dùng không tồn tại"));
        assertActive(user);
        assertPortal(user, portalType);
        return new AuthenticationResult(buildAuthResponse(user), rotated.rawToken(), portalType);
    }

    @Transactional(readOnly = true)
    public UserSummaryDto getCurrentUser(String bearerToken) {
        UserEntity user = authenticatedUser(bearerToken);
        assertActive(user);
        return toUserSummary(user);
    }

    @Transactional
    public void logout(
            String bearerToken,
            String refreshToken,
            PortalType portalType,
            String clientIp
    ) {
        Optional<UUID> refreshUserId = refreshTokenService.revoke(refreshToken, portalType);
        UUID accessUserId = null;

        if (bearerToken != null && bearerToken.startsWith("Bearer ")) {
            String token = extractToken(bearerToken);
            try {
                JWTClaimsSet claims = jwtTokenService.parseAndValidate(token);
                assertPortalClaim(claims, portalType);
                accessUserId = parseSubject(claims);
                jwtTokenService.blacklistAccessToken(token);
            } catch (IllegalArgumentException ignored) {
                // Access token đã hết hạn vẫn phải cho phép thu hồi refresh token.
            }
        }

        if (accessUserId != null && refreshUserId.isPresent() && !accessUserId.equals(refreshUserId.get())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập không khớp");
        }
        UUID auditUserId = accessUserId != null ? accessUserId : refreshUserId.orElse(null);
        if (auditUserId != null) {
            recordAudit(auditUserId, "LOGOUT", clientIp);
        }
    }

    @Transactional
    public void changePassword(
            String bearerToken,
            ChangePasswordRequest request,
            PortalType portalType,
            String clientIp
    ) {
        String token = extractToken(bearerToken);
        JWTClaimsSet claims = jwtTokenService.parseAndValidate(token);
        assertPortalClaim(claims, portalType);

        UserEntity user = userRepository.findById(parseSubject(claims))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Người dùng không tồn tại"));
        assertActive(user);
        assertPortal(user, portalType);

        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu hiện tại không chính xác");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu mới phải khác mật khẩu hiện tại");
        }
        validatePasswordStrength(request.newPassword());

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setMustChangePassword(false);
        userRepository.save(user);
        refreshTokenService.revokeAll(user.getUserId());
        jwtTokenService.blacklistAccessToken(token);
        recordAudit(user.getUserId(), "PASSWORD_CHANGE", clientIp);
    }

    private AuthenticationResult issueAuthentication(
            UserEntity user,
            PortalType portalType,
            String clientIp,
            String userAgent
    ) {
        String refreshToken = refreshTokenService.issue(user.getUserId(), portalType, clientIp, userAgent);
        return new AuthenticationResult(buildAuthResponse(user), refreshToken, portalType);
    }

    private AuthResponse buildAuthResponse(UserEntity user) {
        UserSummaryDto summary = toUserSummary(user);
        String accessToken = jwtTokenService.generateAccessToken(
                summary.id(),
                summary.username(),
                summary.displayName(),
                summary.userType(),
                summary.mustChangePassword(),
                summary.roles(),
                summary.permissions()
        );
        return new AuthResponse(
                accessToken,
                "Bearer",
                jwtTokenService.getAccessTokenTtlSeconds(),
                summary
        );
    }

    private UserSummaryDto toUserSummary(UserEntity user) {
        List<String> roles = user.getRoles().stream()
                .map(role -> RoleRouteResolver.normalizeRoleCode(role.getRoleCode()))
                .distinct()
                .sorted()
                .toList();

        List<String> permissions = user.getRoles().stream()
                .flatMap(role -> role.getPermissions().stream())
                .map(PermissionEntity::getPermissionCode)
                .distinct()
                .sorted()
                .toList();

        return new UserSummaryDto(
                user.getUserId(),
                user.getUsername(),
                user.getFullName(),
                user.getEmail(),
                user.getDepartment(),
                user.getUserType(),
                user.isMustChangePassword(),
                roles,
                permissions,
                RoleRouteResolver.resolveDefaultRoute(roles)
        );
    }

    private UserEntity authenticatedUser(String bearerToken) {
        JWTClaimsSet claims = jwtTokenService.parseAndValidate(extractToken(bearerToken));
        return userRepository.findById(parseSubject(claims))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Người dùng không tồn tại"));
    }

    private UUID parseSubject(JWTClaimsSet claims) {
        try {
            return UUID.fromString(claims.getSubject());
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token không hợp lệ");
        }
    }

    private void assertActive(UserEntity user) {
        if (!user.isActive() || user.getLockedAt() != null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tài khoản đã bị khóa hoặc ngừng kích hoạt");
        }
    }

    private void assertPortal(UserEntity user, PortalType portalType) {
        boolean hasCustomerRole = user.getRoles().stream()
                .map(role -> RoleRouteResolver.normalizeRoleCode(role.getRoleCode()))
                .anyMatch("CUSTOMER"::equals);
        boolean hasInternalRole = user.getRoles().stream()
                .map(role -> RoleRouteResolver.normalizeRoleCode(role.getRoleCode()))
                .anyMatch(role -> !"CUSTOMER".equals(role));
        boolean rolesMatchPortal = portalType == PortalType.CUSTOMER
                ? hasCustomerRole && !hasInternalRole
                : hasInternalRole && !hasCustomerRole;

        if (!portalType.accepts(user.getUserType()) || !rolesMatchPortal) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, portalError(portalType));
        }
    }

    private void assertPortalClaim(JWTClaimsSet claims, PortalType portalType) {
        Object userType = claims.getClaim("userType");
        if (userType == null || !portalType.accepts(userType.toString())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, portalError(portalType));
        }
    }

    private String portalError(PortalType portalType) {
        return portalType == PortalType.CUSTOMER
                ? "Tài khoản này không thuộc Cổng Khách hàng"
                : "Tài khoản này không thuộc Cổng Nội bộ";
    }

    private void validatePasswordStrength(String password) {
        String value = password.toLowerCase(Locale.ROOT);
        boolean hasUpper = password.chars().anyMatch(Character::isUpperCase);
        boolean hasLower = password.chars().anyMatch(Character::isLowerCase);
        boolean hasDigit = password.chars().anyMatch(Character::isDigit);
        boolean hasSpecial = password.chars().anyMatch(character -> !Character.isLetterOrDigit(character));
        if (!hasUpper || !hasLower || !hasDigit || !hasSpecial || value.contains("password")) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Mật khẩu mới phải có chữ hoa, chữ thường, chữ số và ký tự đặc biệt"
            );
        }
    }

    private void recordAudit(UUID userId, String action, String clientIp) {
        AuditLogEntity log = new AuditLogEntity();
        log.setUserId(userId);
        log.setAction(action);
        log.setEntityName("users");
        log.setEntityId(userId.toString());
        log.setIpAddress(clientIp != null && clientIp.length() <= 45 ? clientIp : null);
        log.setCreatedAt(LocalDateTime.now());
        auditLogRepository.save(log);
    }

    private String extractToken(String bearerToken) {
        if (bearerToken == null || !bearerToken.startsWith("Bearer ")) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Thiếu Bearer token");
        }
        String token = bearerToken.substring(7).trim();
        if (token.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Thiếu Bearer token");
        }
        return token;
    }

    private ResponseStatusException invalidCredentials() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Email hoặc mật khẩu không chính xác");
    }
}
