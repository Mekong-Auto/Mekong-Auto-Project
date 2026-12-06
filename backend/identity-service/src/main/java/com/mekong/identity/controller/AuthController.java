package com.mekong.identity.controller;

import com.mekong.identity.dto.*;
import com.mekong.identity.service.AuthService;
import com.mekong.identity.service.JwtTokenService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.List;
import java.util.Map;

@RestController
public class AuthController {

    private static final String CUSTOMER_COOKIE = "mekong_refresh_customer";
    private static final String INTERNAL_COOKIE = "mekong_refresh_internal";

    private final AuthService authService;
    private final JwtTokenService jwtTokenService;

    @Value("${identity.cookie.secure:false}")
    private boolean secureCookie;

    @Value("${identity.cookie.same-site:Lax}")
    private String sameSite;

    public AuthController(AuthService authService, JwtTokenService jwtTokenService) {
        this.authService = authService;
        this.jwtTokenService = jwtTokenService;
    }

    @GetMapping({"/health", "/api/v1/auth/health"})
    public ResponseEntity<Map<String, Object>> health() {
        return ResponseEntity.ok(Map.of("status", "UP", "service", "identity-service"));
    }

    @GetMapping({"/.well-known/jwks.json", "/api/v1/auth/.well-known/jwks.json"})
    public ResponseEntity<Map<String, Object>> jwks() {
        return ResponseEntity.ok(jwtTokenService.getJwkSetJson());
    }

    // =========================================================================
    // CỔNG KHÁCH HÀNG (CUSTOMER PORTAL)
    // =========================================================================
    @PostMapping("/api/v1/auth/customer/register")
    public ResponseEntity<Map<String, Object>> customerRegister(
            @Valid @RequestBody RegisterCustomerRequest request,
            HttpServletRequest servletRequest
    ) {
        Map<String, Object> data = authService.registerCustomer(request, clientIp(servletRequest));
        return ResponseEntity.status(201).body(Map.of(
                "data", data,
                "message", "Đăng ký thành công. Vui lòng nhập mã OTP để kích hoạt tài khoản."
        ));
    }

    @PostMapping("/api/v1/auth/customer/verify-otp")
    public ResponseEntity<Map<String, Object>> customerVerifyOtp(
            @Valid @RequestBody VerifyOtpRequest request,
            HttpServletRequest servletRequest
    ) {
        authService.verifyCustomerOtp(request, clientIp(servletRequest));
        return ResponseEntity.ok(Map.of("message", "Xác minh tài khoản thành công. Bạn có thể đăng nhập ngay."));
    }

    @PostMapping("/api/v1/auth/customer/resend-otp")
    public ResponseEntity<Map<String, Object>> customerResendOtp(@RequestBody Map<String, String> body) {
        Map<String, Object> data = authService.resendCustomerOtp(body.get("identifier"));
        return ResponseEntity.ok(Map.of("data", data, "message", "Nếu tài khoản chưa xác minh, mã OTP mới đã được gửi."));
    }

    @PostMapping("/api/v1/auth/customer/login")
    public ResponseEntity<Map<String, Object>> customerLogin(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest servletRequest
    ) {
        return handleLogin(request, PortalType.CUSTOMER, servletRequest);
    }

    @PostMapping("/api/v1/auth/customer/refresh")
    public ResponseEntity<Map<String, Object>> customerRefresh(
            @CookieValue(name = CUSTOMER_COOKIE, required = false) String cookieToken,
            @RequestBody(required = false) Map<String, String> body
    ) {
        String token = (cookieToken != null && !cookieToken.isBlank())
                ? cookieToken
                : (body != null ? body.get("refreshToken") : null);
        return handleRefresh(token, PortalType.CUSTOMER);
    }

    @PostMapping("/api/v1/auth/customer/logout")
    public ResponseEntity<Map<String, Object>> customerLogout(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @CookieValue(name = CUSTOMER_COOKIE, required = false) String cookieToken,
            @RequestBody(required = false) Map<String, String> body,
            HttpServletRequest servletRequest
    ) {
        String refreshToken = (cookieToken != null && !cookieToken.isBlank())
                ? cookieToken
                : (body != null ? body.get("refreshToken") : null);
        return handleLogout(authorization, refreshToken, PortalType.CUSTOMER, servletRequest);
    }

    @PostMapping("/api/v1/auth/customer/forgot-password")
    public ResponseEntity<Map<String, Object>> customerForgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request
    ) {
        Map<String, Object> data = authService.forgotCustomerPassword(request);
        return ResponseEntity.ok(Map.of(
                "data", data,
                "message", "Nếu tài khoản tồn tại, mã OTP khôi phục mật khẩu đã được gửi."
        ));
    }

    @PostMapping("/api/v1/auth/customer/reset-password")
    public ResponseEntity<Map<String, Object>> customerResetPassword(
            @Valid @RequestBody ResetPasswordRequest request,
            HttpServletRequest servletRequest
    ) {
        authService.resetCustomerPassword(request, clientIp(servletRequest));
        return ResponseEntity.ok(Map.of("message", "Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại."));
    }

    @PostMapping("/api/v1/auth/customer/change-password")
    public ResponseEntity<Map<String, Object>> customerChangePassword(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @Valid @RequestBody ChangePasswordRequest request,
            HttpServletRequest servletRequest
    ) {
        authService.changePassword(authorization, request, PortalType.CUSTOMER, clientIp(servletRequest));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, clearCookie(PortalType.CUSTOMER).toString())
                .body(Map.of("message", "Đổi mật khẩu thành công. Vui lòng đăng nhập lại."));
    }

    // =========================================================================
    // CỔNG NỘI BỘ (INTERNAL / STAFF / ADMIN PORTAL)
    // =========================================================================
    @PostMapping("/api/v1/auth/internal/login")
    public ResponseEntity<Map<String, Object>> internalLogin(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest servletRequest
    ) {
        return handleLogin(request, PortalType.INTERNAL, servletRequest);
    }

    @PostMapping("/api/v1/auth/internal/refresh")
    public ResponseEntity<Map<String, Object>> internalRefresh(
            @CookieValue(name = INTERNAL_COOKIE, required = false) String cookieToken,
            @RequestBody(required = false) Map<String, String> body
    ) {
        String token = (cookieToken != null && !cookieToken.isBlank())
                ? cookieToken
                : (body != null ? body.get("refreshToken") : null);
        return handleRefresh(token, PortalType.INTERNAL);
    }

    @PostMapping("/api/v1/auth/internal/logout")
    public ResponseEntity<Map<String, Object>> internalLogout(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @CookieValue(name = INTERNAL_COOKIE, required = false) String cookieToken,
            @RequestBody(required = false) Map<String, String> body,
            HttpServletRequest servletRequest
    ) {
        String refreshToken = (cookieToken != null && !cookieToken.isBlank())
                ? cookieToken
                : (body != null ? body.get("refreshToken") : null);
        return handleLogout(authorization, refreshToken, PortalType.INTERNAL, servletRequest);
    }

    @PostMapping("/api/v1/auth/internal/change-password")
    public ResponseEntity<Map<String, Object>> internalChangePassword(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @Valid @RequestBody ChangePasswordRequest request,
            HttpServletRequest servletRequest
    ) {
        authService.changePassword(authorization, request, PortalType.INTERNAL, clientIp(servletRequest));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, clearCookie(PortalType.INTERNAL).toString())
                .body(Map.of("message", "Đổi mật khẩu thành công. Vui lòng đăng nhập lại."));
    }

    // =========================================================================
    // PHIÊN ĐĂNG NHẬP & THIẾT BỊ (DÙNG CHUNG)
    // =========================================================================
    @GetMapping("/api/v1/auth/me")
    public ResponseEntity<Map<String, Object>> me(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization
    ) {
        return ResponseEntity.ok(Map.of("data", authService.getCurrentUser(authorization)));
    }

    @GetMapping("/api/v1/auth/sessions")
    public ResponseEntity<Map<String, Object>> sessions(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization
    ) {
        List<SessionDto> list = authService.listSessions(authorization);
        return ResponseEntity.ok(Map.of("data", list));
    }

    @DeleteMapping("/api/v1/auth/sessions/{sessionId}")
    public ResponseEntity<Map<String, Object>> revokeSession(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable("sessionId") String sessionId
    ) {
        authService.revokeSession(authorization, sessionId);
        return ResponseEntity.ok(Map.of("message", "Đã đăng xuất thiết bị được chọn"));
    }

    @PostMapping("/api/v1/auth/logout-all")
    public ResponseEntity<Map<String, Object>> logoutAll(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            HttpServletRequest servletRequest
    ) {
        authService.logoutAll(authorization, clientIp(servletRequest));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, clearCookie(PortalType.CUSTOMER).toString())
                .header(HttpHeaders.SET_COOKIE, clearCookie(PortalType.INTERNAL).toString())
                .body(Map.of("message", "Đã đăng xuất khỏi tất cả thiết bị"));
    }

    private ResponseEntity<Map<String, Object>> handleLogin(
            LoginRequest request,
            PortalType portalType,
            HttpServletRequest servletRequest
    ) {
        AuthenticationResult result = authService.login(
                request,
                portalType,
                clientIp(servletRequest),
                servletRequest.getHeader(HttpHeaders.USER_AGENT)
        );
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshCookie(result).toString())
                .body(Map.of("data", result.response(), "message", "Đăng nhập thành công"));
    }

    private ResponseEntity<Map<String, Object>> handleRefresh(String refreshToken, PortalType portalType) {
        AuthenticationResult result = authService.refresh(refreshToken, portalType);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshCookie(result).toString())
                .body(Map.of("data", result.response(), "message", "Làm mới phiên thành công"));
    }

    private ResponseEntity<Map<String, Object>> handleLogout(
            String authorization,
            String refreshToken,
            PortalType portalType,
            HttpServletRequest servletRequest
    ) {
        authService.logout(authorization, refreshToken, clientIp(servletRequest));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, clearCookie(portalType).toString())
                .body(Map.of("message", "Đăng xuất thành công"));
    }

    private ResponseCookie refreshCookie(AuthenticationResult result) {
        return ResponseCookie.from(cookieName(result.portalType()), result.refreshToken())
                .httpOnly(true)
                .secure(secureCookie)
                .sameSite(sameSite)
                .path(cookiePath(result.portalType()))
                .maxAge(Duration.ofSeconds(result.refreshTtlSeconds()))
                .build();
    }

    private ResponseCookie clearCookie(PortalType portalType) {
        return ResponseCookie.from(cookieName(portalType), "")
                .httpOnly(true)
                .secure(secureCookie)
                .sameSite(sameSite)
                .path(cookiePath(portalType))
                .maxAge(Duration.ZERO)
                .build();
    }

    private String cookieName(PortalType portalType) {
        return portalType == PortalType.CUSTOMER ? CUSTOMER_COOKIE : INTERNAL_COOKIE;
    }

    private String cookiePath(PortalType portalType) {
        return "/api/v1/auth/" + portalType.pathSegment();
    }

    private String clientIp(HttpServletRequest request) {
        String forwardedFor = request.getHeader("X-Forwarded-For");
        if (forwardedFor != null && !forwardedFor.isBlank()) {
            String firstHop = forwardedFor.split(",", 2)[0].trim();
            return firstHop.length() <= 45 ? firstHop : "unknown";
        }
        String remoteAddress = request.getRemoteAddr();
        return remoteAddress != null && remoteAddress.length() <= 45 ? remoteAddress : "unknown";
    }
}
