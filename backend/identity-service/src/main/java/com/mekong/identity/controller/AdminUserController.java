package com.mekong.identity.controller;

import com.mekong.identity.dto.admin.*;
import com.mekong.identity.service.AdminUserService;
import com.mekong.identity.service.JwtTokenService;
import com.nimbusds.jwt.JWTClaimsSet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.text.ParseException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping({"/api/v1/identity/admin", "/api/admin"})
public class AdminUserController {

    private final AdminUserService adminUserService;
    private final JwtTokenService jwtTokenService;

    public AdminUserController(AdminUserService adminUserService, JwtTokenService jwtTokenService) {
        this.adminUserService = adminUserService;
        this.jwtTokenService = jwtTokenService;
    }

    @GetMapping("/users")
    public ResponseEntity<Map<String, Object>> listUsers(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam(value = "search", required = false) String search,
            @RequestParam(value = "role", required = false) String role,
            @RequestParam(value = "portal", required = false) String portal,
            @RequestParam(value = "status", required = false) AdminAccountStatus status,
            @RequestParam(value = "createdFrom", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate createdFrom,
            @RequestParam(value = "createdTo", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate createdTo,
            @RequestParam(value = "sortBy", defaultValue = "createdAt") String sortBy,
            @RequestParam(value = "sortDir", defaultValue = "desc") String sortDir,
            @RequestParam(value = "page", defaultValue = "1") int page,
            @RequestParam(value = "size", defaultValue = "20") int size
    ) {
        requireSystemAdmin(authorization);
        return ResponseEntity.ok(adminUserService.listUsers(
                search, role, portal, status, createdFrom, createdTo, sortBy, sortDir, page, size
        ));
    }

    @PostMapping("/users")
    public ResponseEntity<Map<String, Object>> createUser(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @Valid @RequestBody AdminCreateUserRequest request,
            HttpServletRequest servletRequest
    ) {
        UUID actorId = requireSystemAdmin(authorization);
        Map<String, Object> data = adminUserService.createUser(request, actorId, clientIp(servletRequest));
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "data", data,
                "message", "Tạo tài khoản thành công. Người dùng phải đổi mật khẩu ở lần đăng nhập đầu tiên."
        ));
    }

    @GetMapping("/users/{id}")
    public ResponseEntity<Map<String, Object>> getUserDetail(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable("id") UUID id
    ) {
        requireSystemAdmin(authorization);
        return ResponseEntity.ok(Map.of("data", adminUserService.getUserDetail(id)));
    }

    @RequestMapping(value = "/users/{id}", method = {RequestMethod.PUT, RequestMethod.PATCH})
    public ResponseEntity<Map<String, Object>> updateUser(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable("id") UUID id,
            @Valid @RequestBody AdminUpdateUserRequest request,
            HttpServletRequest servletRequest
    ) {
        UUID actorId = requireSystemAdmin(authorization);
        AdminUserDto updated = adminUserService.updateUser(id, request, actorId, clientIp(servletRequest));
        return ResponseEntity.ok(Map.of("data", updated, "message", "Cập nhật tài khoản thành công"));
    }

    @PatchMapping("/users/{id}/status")
    public ResponseEntity<Map<String, Object>> updateStatus(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable("id") UUID id,
            @Valid @RequestBody AdminStatusChangeRequest request,
            HttpServletRequest servletRequest
    ) {
        UUID actorId = requireSystemAdmin(authorization);
        AdminUserDto updated = adminUserService.updateStatus(id, request, actorId, clientIp(servletRequest));
        return ResponseEntity.ok(Map.of("data", updated, "message", "Cập nhật trạng thái tài khoản thành công"));
    }

    @PatchMapping("/users/{id}/role")
    public ResponseEntity<Map<String, Object>> assignRole(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable("id") UUID id,
            @Valid @RequestBody AdminRoleAssignRequest request,
            HttpServletRequest servletRequest
    ) {
        UUID actorId = requireSystemAdmin(authorization);
        AdminUserDto updated = adminUserService.assignRole(id, request, actorId, clientIp(servletRequest));
        return ResponseEntity.ok(Map.of("data", updated, "message", "Cập nhật Role thành công"));
    }

    @PostMapping("/users/{id}/reset-password")
    public ResponseEntity<Map<String, Object>> resetPassword(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable("id") UUID id,
            @Valid @RequestBody(required = false) AdminResetPasswordRequest request,
            HttpServletRequest servletRequest
    ) {
        UUID actorId = requireSystemAdmin(authorization);
        Map<String, Object> data = adminUserService.resetPassword(id, request, actorId, clientIp(servletRequest));
        return ResponseEntity.ok(Map.of(
                "data", data,
                "message", "Đã đặt lại mật khẩu tạm và yêu cầu đổi mật khẩu ở lần đăng nhập tiếp theo."
        ));
    }

    @PostMapping("/users/{id}/offboarding")
    public ResponseEntity<Map<String, Object>> offboardEmployee(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable("id") UUID id,
            @Valid @RequestBody(required = false) AdminOffboardingRequest request,
            HttpServletRequest servletRequest
    ) {
        UUID actorId = requireSystemAdmin(authorization);
        AdminUserDto updated = adminUserService.offboardEmployee(id, request, actorId, clientIp(servletRequest));
        return ResponseEntity.ok(Map.of("data", updated, "message", "Đã vô hiệu hóa tài khoản nhân viên nghỉ việc"));
    }

    @GetMapping("/roles")
    public ResponseEntity<Map<String, Object>> listRoles(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization
    ) {
        requireSystemAdmin(authorization);
        return ResponseEntity.ok(Map.of("data", adminUserService.listRoles()));
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<Map<String, Object>> listAuditLogs(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam(value = "actorId", required = false) UUID actorId,
            @RequestParam(value = "targetUserId", required = false) UUID targetUserId,
            @RequestParam(value = "action", required = false) String action,
            @RequestParam(value = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(value = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(value = "page", defaultValue = "1") int page,
            @RequestParam(value = "size", defaultValue = "20") int size
    ) {
        requireSystemAdmin(authorization);
        return ResponseEntity.ok(adminUserService.listAuditLogs(actorId, targetUserId, action, from, to, page, size));
    }

    @GetMapping("/login-history")
    public ResponseEntity<Map<String, Object>> listLoginHistory(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam(value = "userId", required = false) UUID userId,
            @RequestParam(value = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(value = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(value = "page", defaultValue = "1") int page,
            @RequestParam(value = "size", defaultValue = "20") int size
    ) {
        requireSystemAdmin(authorization);
        return ResponseEntity.ok(adminUserService.listLoginHistory(userId, from, to, page, size));
    }

    @GetMapping("/user-statistics")
    public ResponseEntity<Map<String, Object>> getUserStatistics(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization
    ) {
        requireSystemAdmin(authorization);
        return ResponseEntity.ok(Map.of("data", adminUserService.getUserStatistics()));
    }

    private UUID requireSystemAdmin(String authorization) {
        if (authorization == null || !authorization.startsWith("Bearer ") || authorization.substring(7).isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Yêu cầu Bearer token hợp lệ");
        }
        JWTClaimsSet claims = jwtTokenService.parseAndValidate(authorization.substring(7).trim());
        try {
            List<String> roles = claims.getStringListClaim("roles");
            boolean isSystemAdmin = roles != null && roles.stream()
                    .anyMatch(r -> "SYSTEM_ADMIN".equalsIgnoreCase(r) || "ROLE_SYSTEM_ADMIN".equalsIgnoreCase(r));
            if (!isSystemAdmin) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Chỉ ROLE_SYSTEM_ADMIN mới có quyền quản trị tài khoản");
            }
            return UUID.fromString(claims.getSubject());
        } catch (ParseException | IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token không hợp lệ");
        }
    }

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
