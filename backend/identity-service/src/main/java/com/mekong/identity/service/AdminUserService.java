package com.mekong.identity.service;

import com.mekong.identity.dto.admin.*;
import com.mekong.identity.entity.AuditLogEntity;
import com.mekong.identity.entity.RoleEntity;
import com.mekong.identity.entity.UserEntity;
import com.mekong.identity.repository.AuditLogRepository;
import com.mekong.identity.repository.RoleRepository;
import com.mekong.identity.repository.UserRepository;
import org.springframework.data.domain.Sort;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class AdminUserService {

    private static final String PENDING_VERIFY_PREFIX = "auth:pending_verify:";
    private static final String SYSTEM_ADMIN_ROLE_CODE = "ROLE_SYSTEM_ADMIN";
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final String UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final String LOWER = "abcdefghijkmnopqrstuvwxyz";
    private static final String DIGITS = "23456789";
    private static final String SPECIAL = "@#$%!&*";
    private static final String ALL_TEMP_CHARS = UPPER + LOWER + DIGITS + SPECIAL;

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final AuditLogRepository auditLogRepository;
    private final PasswordEncoder passwordEncoder;
    private final PasswordPolicyService passwordPolicyService;
    private final RefreshTokenService refreshTokenService;
    private final StringRedisTemplate redisTemplate;

    public AdminUserService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            AuditLogRepository auditLogRepository,
            PasswordEncoder passwordEncoder,
            PasswordPolicyService passwordPolicyService,
            RefreshTokenService refreshTokenService,
            StringRedisTemplate redisTemplate
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.auditLogRepository = auditLogRepository;
        this.passwordEncoder = passwordEncoder;
        this.passwordPolicyService = passwordPolicyService;
        this.refreshTokenService = refreshTokenService;
        this.redisTemplate = redisTemplate;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listUsers(
            String search,
            String role,
            String portal,
            AdminAccountStatus status,
            LocalDate createdFrom,
            LocalDate createdTo,
            String sortBy,
            String sortDir,
            int page,
            int size
    ) {
        int safePage = Math.max(1, page);
        int safeSize = Math.min(100, Math.max(1, size));

        String normalizedSearch = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        String normalizedRole = role == null || role.isBlank() ? "" : toDbRoleCode(role);
        String normalizedPortal = portal == null || portal.isBlank() ? "" : portal.trim().toUpperCase(Locale.ROOT);

        List<AdminUserDto> filtered = userRepository.findAll().stream()
                .map(this::toAdminUserDto)
                .filter(dto -> normalizedSearch.isEmpty() || matchesSearch(dto, normalizedSearch))
                .filter(dto -> normalizedRole.isEmpty() || dto.roles().stream()
                        .anyMatch(r -> toDbRoleCode(r).equals(normalizedRole)))
                .filter(dto -> normalizedPortal.isEmpty() || dto.portal().equalsIgnoreCase(normalizedPortal))
                .filter(dto -> status == null || dto.status() == status)
                .filter(dto -> createdFrom == null || (dto.createdAt() != null && !dto.createdAt().toLocalDate().isBefore(createdFrom)))
                .filter(dto -> createdTo == null || (dto.createdAt() != null && !dto.createdAt().toLocalDate().isAfter(createdTo)))
                .sorted(buildUserComparator(sortBy, sortDir))
                .toList();

        return paginate(filtered, safePage, safeSize);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getUserDetail(UUID userId) {
        UserEntity user = findUserOrThrow(userId);
        List<AdminAuditLogDto> history = auditLogRepository
                .findTop50ByEntityNameAndEntityIdOrderByCreatedAtDesc("users", userId.toString())
                .stream()
                .map(this::toAuditLogDto)
                .toList();
        return Map.of(
                "user", toAdminUserDto(user),
                "history", history
        );
    }

    @Transactional
    public Map<String, Object> createUser(AdminCreateUserRequest request, UUID actorId, String clientIp) {
        String username = request.username().trim();
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String phone = request.phone().trim();
        String fullName = request.fullName().trim().replaceAll("\\s+", " ");

        if (userRepository.existsByUsernameIgnoreCase(username)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Tên đăng nhập đã tồn tại");
        }
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email đã tồn tại");
        }
        if (userRepository.existsByPhone(phone)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Số điện thoại đã tồn tại");
        }

        RoleEntity role = resolveExistingRole(request.roleCode());
        String tempPassword = (request.temporaryPassword() != null && !request.temporaryPassword().isBlank())
                ? request.temporaryPassword()
                : generateSecureTempPassword();
        passwordPolicyService.validate(tempPassword);

        LocalDateTime now = LocalDateTime.now();
        UserEntity user = new UserEntity();
        user.setUserId(UUID.randomUUID());
        user.setUsername(username);
        user.setPasswordHash(passwordEncoder.encode(tempPassword));
        user.setFullName(fullName);
        user.setEmail(email);
        user.setPhone(phone);
        user.setDepartment(trimToNull(request.department()));
        user.setUserType(SYSTEM_USER_TYPE_FOR_ROLE(role.getRoleCode()));
        user.setMustChangePassword(true);
        user.setActive(true);
        user.setLockedAt(null);
        user.setCreatedAt(now);
        user.setUpdatedAt(now);
        user.setRoles(new HashSet<>(Set.of(role)));

        UserEntity saved = userRepository.save(user);
        recordAdminAudit(
                actorId,
                "INSERT",
                saved.getUserId(),
                null,
                Map.of(
                        "username", saved.getUsername(),
                        "roleCode", role.getRoleCode(),
                        "portal", RoleRouteResolver.resolvePortalForRole(role.getRoleCode()),
                        "status", AdminAccountStatus.ACTIVE.name(),
                        "mustChangePassword", true
                ),
                clientIp
        );

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("user", toAdminUserDto(saved));
        result.put("temporaryPassword", tempPassword);
        result.put("mustChangePassword", true);
        return result;
    }

    @Transactional
    public AdminUserDto updateUser(UUID userId, AdminUpdateUserRequest request, UUID actorId, String clientIp) {
        UserEntity user = findUserOrThrow(userId);
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String phone = request.phone().trim();
        String fullName = request.fullName().trim().replaceAll("\\s+", " ");

        if (userRepository.existsByEmailIgnoreCaseAndUserIdNot(email, userId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email đã được sử dụng bởi tài khoản khác");
        }
        if (userRepository.existsByPhoneAndUserIdNot(phone, userId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Số điện thoại đã được sử dụng bởi tài khoản khác");
        }

        Map<String, Object> before = snapshotUserForAudit(user);

        String previousPortal = RoleRouteResolver.resolvePortal(
                user.getRoles().stream().map(RoleEntity::getRoleCode).toList()
        );

        user.setFullName(fullName);
        user.setEmail(email);
        user.setPhone(phone);
        user.setDepartment(trimToNull(request.department()));

        boolean roleChanged = false;
        if (request.roleCode() != null && !request.roleCode().isBlank()) {
            RoleEntity newRole = resolveExistingRole(request.roleCode());
            boolean currentlyAdmin = hasRole(user, SYSTEM_ADMIN_ROLE_CODE);
            if (currentlyAdmin && !SYSTEM_ADMIN_ROLE_CODE.equals(newRole.getRoleCode())) {
                assertNotLastActiveSystemAdmin(user);
            }
            user.setRoles(new HashSet<>(Set.of(newRole)));
            user.setUserType(SYSTEM_USER_TYPE_FOR_ROLE(newRole.getRoleCode()));
            roleChanged = true;
        }
        user.setUpdatedAt(LocalDateTime.now());

        UserEntity saved = userRepository.save(user);
        String nextPortal = RoleRouteResolver.resolvePortal(
                saved.getRoles().stream().map(RoleEntity::getRoleCode).toList()
        );
        if (roleChanged && !previousPortal.equals(nextPortal)) {
            refreshTokenService.revokeAllSessions(userId);
        }

        recordAdminAudit(actorId, "UPDATE", userId, before, snapshotUserForAudit(saved), clientIp);
        return toAdminUserDto(saved);
    }

    @Transactional
    public AdminUserDto updateStatus(UUID userId, AdminStatusChangeRequest request, UUID actorId, String clientIp) {
        if (request.status() == AdminAccountStatus.PENDING) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không thể chuyển thủ công sang trạng thái PENDING");
        }

        UserEntity user = findUserOrThrow(userId);
        Map<String, Object> before = snapshotUserForAudit(user);

        if ((request.status() == AdminAccountStatus.LOCKED || request.status() == AdminAccountStatus.DISABLED)
                && hasRole(user, SYSTEM_ADMIN_ROLE_CODE) && user.isActive()) {
            assertNotLastActiveSystemAdmin(user);
        }

        switch (request.status()) {
            case ACTIVE -> {
                user.setActive(true);
                user.setLockedAt(null);
                redisTemplate.delete(PENDING_VERIFY_PREFIX + userId);
            }
            case LOCKED -> {
                user.setActive(false);
                user.setLockedAt(LocalDateTime.now());
                refreshTokenService.revokeAllSessions(userId);
            }
            case DISABLED -> {
                user.setActive(false);
                user.setLockedAt(null);
                refreshTokenService.revokeAllSessions(userId);
            }
            case PENDING -> {
                // Đã chặn phía trên
            }
        }
        user.setUpdatedAt(LocalDateTime.now());

        UserEntity saved = userRepository.save(user);
        Map<String, Object> after = new LinkedHashMap<>(snapshotUserForAudit(saved));
        if (request.reason() != null && !request.reason().isBlank()) {
            after.put("reason", request.reason().trim());
        }
        recordAdminAudit(actorId, "UPDATE", userId, before, after, clientIp);
        return toAdminUserDto(saved);
    }

    @Transactional
    public AdminUserDto assignRole(UUID userId, AdminRoleAssignRequest request, UUID actorId, String clientIp) {
        UserEntity user = findUserOrThrow(userId);
        RoleEntity newRole = resolveExistingRole(request.roleCode());
        Map<String, Object> before = snapshotUserForAudit(user);

        if (hasRole(user, SYSTEM_ADMIN_ROLE_CODE) && !SYSTEM_ADMIN_ROLE_CODE.equals(newRole.getRoleCode())) {
            assertNotLastActiveSystemAdmin(user);
        }

        String previousPortal = RoleRouteResolver.resolvePortal(
                user.getRoles().stream().map(RoleEntity::getRoleCode).toList()
        );
        user.setRoles(new HashSet<>(Set.of(newRole)));
        user.setUserType(SYSTEM_USER_TYPE_FOR_ROLE(newRole.getRoleCode()));
        user.setUpdatedAt(LocalDateTime.now());

        UserEntity saved = userRepository.save(user);
        String nextPortal = RoleRouteResolver.resolvePortalForRole(newRole.getRoleCode());
        if (!previousPortal.equals(nextPortal)) {
            refreshTokenService.revokeAllSessions(userId);
        }

        Map<String, Object> after = new LinkedHashMap<>(snapshotUserForAudit(saved));
        if (request.reason() != null && !request.reason().isBlank()) {
            after.put("reason", request.reason().trim());
        }
        recordAdminAudit(actorId, "UPDATE", userId, before, after, clientIp);
        return toAdminUserDto(saved);
    }

    @Transactional
    public Map<String, Object> resetPassword(UUID userId, AdminResetPasswordRequest request, UUID actorId, String clientIp) {
        UserEntity user = findUserOrThrow(userId);
        String tempPassword = (request != null && request.temporaryPassword() != null && !request.temporaryPassword().isBlank())
                ? request.temporaryPassword()
                : generateSecureTempPassword();
        passwordPolicyService.validate(tempPassword);

        user.setPasswordHash(passwordEncoder.encode(tempPassword));
        user.setMustChangePassword(true);
        user.setUpdatedAt(LocalDateTime.now());
        userRepository.save(user);

        // Thu hồi toàn bộ token/phiên hiện có theo chính sách bảo mật khi reset mật khẩu
        refreshTokenService.revokeAllSessions(userId);

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("resetBy", actorId.toString());
        details.put("mustChangePassword", true);
        if (request != null && request.reason() != null && !request.reason().isBlank()) {
            details.put("reason", request.reason().trim());
        }
        recordAdminAudit(actorId, "OVERRIDE", userId, Map.of("mustChangePassword", false), details, clientIp);

        return Map.of(
                "userId", userId,
                "username", user.getUsername(),
                "temporaryPassword", tempPassword,
                "mustChangePassword", true
        );
    }

    @Transactional
    public AdminUserDto offboardEmployee(UUID userId, AdminOffboardingRequest request, UUID actorId, String clientIp) {
        UserEntity user = findUserOrThrow(userId);
        if (!"INTERNAL".equals(user.getUserType())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Chỉ áp dụng offboarding cho tài khoản nhân sự nội bộ");
        }
        if (hasRole(user, SYSTEM_ADMIN_ROLE_CODE) && user.isActive()) {
            assertNotLastActiveSystemAdmin(user);
        }

        Map<String, Object> before = snapshotUserForAudit(user);
        user.setActive(false);
        user.setLockedAt(null);
        user.setUpdatedAt(LocalDateTime.now());
        UserEntity saved = userRepository.save(user);

        refreshTokenService.revokeAllSessions(userId);

        Map<String, Object> after = new LinkedHashMap<>(snapshotUserForAudit(saved));
        after.put("offboarded", true);
        after.put("resignationDate", (request != null && request.resignationDate() != null)
                ? request.resignationDate().toString()
                : LocalDate.now().toString());
        if (request != null && request.reason() != null && !request.reason().isBlank()) {
            after.put("reason", request.reason().trim());
        }
        recordAdminAudit(actorId, "OVERRIDE", userId, before, after, clientIp);
        return toAdminUserDto(saved);
    }

    @Transactional(readOnly = true)
    public List<AdminRoleDto> listRoles() {
        return roleRepository.findAll(Sort.by(Sort.Direction.ASC, "roleId")).stream()
                .map(r -> new AdminRoleDto(
                        r.getRoleId(),
                        r.getRoleCode(),
                        r.getRoleName(),
                        r.getDescription(),
                        RoleRouteResolver.resolvePortalForRole(r.getRoleCode())
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listAuditLogs(
            UUID actorId,
            UUID targetUserId,
            String action,
            LocalDate from,
            LocalDate to,
            int page,
            int size
    ) {
        int safePage = Math.max(1, page);
        int safeSize = Math.min(100, Math.max(1, size));
        String targetStr = targetUserId == null ? "" : targetUserId.toString();
        String normAction = action == null ? "" : action.trim().toUpperCase(Locale.ROOT);

        List<AdminAuditLogDto> filtered = auditLogRepository.findAll(Sort.by(Sort.Direction.DESC, "createdAt")).stream()
                .filter(log -> actorId == null || actorId.equals(log.getUserId()))
                .filter(log -> targetStr.isEmpty() || targetStr.equals(log.getEntityId()))
                .filter(log -> normAction.isEmpty() || normAction.equalsIgnoreCase(log.getAction()))
                .filter(log -> from == null || (log.getCreatedAt() != null && !log.getCreatedAt().toLocalDate().isBefore(from)))
                .filter(log -> to == null || (log.getCreatedAt() != null && !log.getCreatedAt().toLocalDate().isAfter(to)))
                .map(this::toAuditLogDto)
                .toList();

        return paginate(filtered, safePage, safeSize);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listLoginHistory(
            UUID userId,
            LocalDate from,
            LocalDate to,
            int page,
            int size
    ) {
        int safePage = Math.max(1, page);
        int safeSize = Math.min(100, Math.max(1, size));
        Map<UUID, UserEntity> usersById = new HashMap<>();
        userRepository.findAll().forEach(u -> usersById.put(u.getUserId(), u));

        List<Map<String, Object>> filtered = auditLogRepository.findAll(Sort.by(Sort.Direction.DESC, "createdAt")).stream()
                .filter(log -> "LOGIN".equalsIgnoreCase(log.getAction()))
                .filter(log -> userId == null || userId.equals(log.getUserId()))
                .filter(log -> from == null || (log.getCreatedAt() != null && !log.getCreatedAt().toLocalDate().isBefore(from)))
                .filter(log -> to == null || (log.getCreatedAt() != null && !log.getCreatedAt().toLocalDate().isAfter(to)))
                .map(log -> {
                    UserEntity u = log.getUserId() != null ? usersById.get(log.getUserId()) : null;
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("logId", log.getLogId());
                    item.put("userId", log.getUserId());
                    item.put("username", u != null ? u.getUsername() : null);
                    item.put("fullName", u != null ? u.getFullName() : null);
                    item.put("portal", u != null
                            ? RoleRouteResolver.resolvePortal(u.getRoles().stream().map(RoleEntity::getRoleCode).toList())
                            : null);
                    item.put("ipAddress", log.getIpAddress());
                    item.put("loginAt", log.getCreatedAt());
                    item.put("result", "SUCCESS");
                    return item;
                })
                .toList();

        return paginate(filtered, safePage, safeSize);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getUserStatistics() {
        List<UserEntity> allUsers = userRepository.findAll();
        long activeCount = 0;
        long lockedCount = 0;
        long disabledCount = 0;
        long pendingCount = 0;
        long neverLoggedInCount = 0;
        Map<String, Long> byRole = new LinkedHashMap<>();

        for (UserEntity u : allUsers) {
            AdminAccountStatus st = resolveStatus(u);
            switch (st) {
                case ACTIVE -> activeCount++;
                case LOCKED -> lockedCount++;
                case DISABLED -> disabledCount++;
                case PENDING -> pendingCount++;
            }
            if (u.getLastLoginAt() == null) {
                neverLoggedInCount++;
            }
            for (RoleEntity r : u.getRoles()) {
                byRole.merge(r.getRoleCode(), 1L, Long::sum);
            }
        }

        long loginsLast7Days = auditLogRepository.countByActionAndCreatedAtAfter(
                "LOGIN",
                LocalDateTime.now().minusDays(7)
        );

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalUsers", allUsers.size());
        stats.put("activeUsers", activeCount);
        stats.put("lockedUsers", lockedCount);
        stats.put("disabledUsers", disabledCount);
        stats.put("pendingUsers", pendingCount);
        stats.put("neverLoggedInUsers", neverLoggedInCount);
        stats.put("usersByRole", byRole);
        stats.put("loginSuccessLast7Days", loginsLast7Days);
        return stats;
    }

    private UserEntity findUserOrThrow(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy tài khoản"));
    }

    private RoleEntity resolveExistingRole(String rawRoleCode) {
        String dbCode = toDbRoleCode(rawRoleCode);
        return roleRepository.findByRoleCode(dbCode)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role không tồn tại trong hệ thống: " + rawRoleCode));
    }

    private void assertNotLastActiveSystemAdmin(UserEntity targetUser) {
        if (!targetUser.isActive()) {
            return;
        }
        long activeAdmins = userRepository.countActiveUsersWithRole(SYSTEM_ADMIN_ROLE_CODE);
        if (activeAdmins <= 1) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Không thể khóa, vô hiệu hóa hoặc hạ quyền System Admin cuối cùng còn hoạt động"
            );
        }
    }

    private boolean hasRole(UserEntity user, String dbRoleCode) {
        return user.getRoles().stream().anyMatch(r -> dbRoleCode.equals(r.getRoleCode()));
    }

    private AdminAccountStatus resolveStatus(UserEntity user) {
        if (user.isActive()) {
            return AdminAccountStatus.ACTIVE;
        }
        boolean pending = Boolean.TRUE.equals(redisTemplate.hasKey(PENDING_VERIFY_PREFIX + user.getUserId()));
        if (pending) {
            return AdminAccountStatus.PENDING;
        }
        return user.getLockedAt() != null ? AdminAccountStatus.LOCKED : AdminAccountStatus.DISABLED;
    }

    private AdminUserDto toAdminUserDto(UserEntity user) {
        List<RoleEntity> sortedRoles = user.getRoles().stream()
                .sorted(Comparator.comparing(RoleEntity::getRoleId, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        List<String> roleCodes = sortedRoles.stream().map(RoleEntity::getRoleCode).toList();
        RoleEntity primary = sortedRoles.isEmpty() ? null : sortedRoles.get(0);
        return new AdminUserDto(
                user.getUserId(),
                user.getUsername(),
                user.getFullName(),
                user.getEmail(),
                user.getPhone(),
                user.getDepartment(),
                user.getUserType(),
                roleCodes,
                primary != null ? primary.getRoleCode() : null,
                primary != null ? primary.getRoleName() : null,
                RoleRouteResolver.resolvePortal(roleCodes),
                resolveStatus(user),
                user.isMustChangePassword(),
                user.getLockedAt(),
                user.getLastLoginAt(),
                user.getCreatedAt(),
                user.getUpdatedAt()
        );
    }

    private AdminAuditLogDto toAuditLogDto(AuditLogEntity log) {
        return new AdminAuditLogDto(
                log.getLogId(),
                log.getUserId(),
                log.getAction(),
                log.getEntityName(),
                log.getEntityId(),
                log.getOldValues(),
                log.getNewValues(),
                log.getIpAddress(),
                log.getCreatedAt()
        );
    }

    private Map<String, Object> snapshotUserForAudit(UserEntity user) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("fullName", user.getFullName());
        map.put("email", user.getEmail());
        map.put("phone", user.getPhone());
        map.put("department", user.getDepartment());
        map.put("userType", user.getUserType());
        map.put("roles", user.getRoles().stream().map(RoleEntity::getRoleCode).sorted().toList());
        map.put("status", resolveStatus(user).name());
        return map;
    }

    private void recordAdminAudit(
            UUID actorId,
            String action,
            UUID targetUserId,
            Map<String, Object> oldValues,
            Map<String, Object> newValues,
            String clientIp
    ) {
        AuditLogEntity log = new AuditLogEntity();
        log.setUserId(actorId);
        log.setAction(action);
        log.setEntityName("users");
        log.setEntityId(targetUserId.toString());
        log.setOldValues(oldValues);
        log.setNewValues(newValues);
        log.setIpAddress(clientIp);
        log.setCreatedAt(LocalDateTime.now());
        auditLogRepository.save(log);
    }

    private boolean matchesSearch(AdminUserDto dto, String q) {
        return containsIgnoreCase(dto.fullName(), q)
                || containsIgnoreCase(dto.username(), q)
                || containsIgnoreCase(dto.email(), q)
                || containsIgnoreCase(dto.phone(), q)
                || dto.userId().toString().toLowerCase(Locale.ROOT).contains(q);
    }

    private boolean containsIgnoreCase(String value, String q) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(q);
    }

    private Comparator<AdminUserDto> buildUserComparator(String sortBy, String sortDir) {
        Comparator<AdminUserDto> cmp = switch (sortBy == null ? "createdAt" : sortBy) {
            case "fullName" -> Comparator.comparing(AdminUserDto::fullName, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER));
            case "lastLoginAt" -> Comparator.comparing(AdminUserDto::lastLoginAt, Comparator.nullsLast(Comparator.naturalOrder()));
            default -> Comparator.comparing(AdminUserDto::createdAt, Comparator.nullsLast(Comparator.naturalOrder()));
        };
        return "asc".equalsIgnoreCase(sortDir) ? cmp : cmp.reversed();
    }

    private <T> Map<String, Object> paginate(List<T> items, int page, int size) {
        int total = items.size();
        int fromIdx = Math.min((page - 1) * size, total);
        int toIdx = Math.min(fromIdx + size, total);
        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return Map.of(
                "data", items.subList(fromIdx, toIdx),
                "meta", Map.of(
                        "page", page,
                        "size", size,
                        "totalElements", total,
                        "totalPages", totalPages
                )
        );
    }

    private String toDbRoleCode(String raw) {
        String trimmed = raw.trim().toUpperCase(Locale.ROOT);
        return trimmed.startsWith("ROLE_") ? trimmed : "ROLE_" + trimmed;
    }

    private String SYSTEM_USER_TYPE_FOR_ROLE(String dbRoleCode) {
        return "ROLE_CUSTOMER".equals(dbRoleCode) ? "CUSTOMER" : "INTERNAL";
    }

    private String trimToNull(String val) {
        if (val == null || val.isBlank()) return null;
        return val.trim();
    }

    private String generateSecureTempPassword() {
        List<Character> chars = new ArrayList<>();
        chars.add(UPPER.charAt(SECURE_RANDOM.nextInt(UPPER.length())));
        chars.add(LOWER.charAt(SECURE_RANDOM.nextInt(LOWER.length())));
        chars.add(DIGITS.charAt(SECURE_RANDOM.nextInt(DIGITS.length())));
        chars.add(SPECIAL.charAt(SECURE_RANDOM.nextInt(SPECIAL.length())));
        for (int i = 0; i < 10; i++) {
            chars.add(ALL_TEMP_CHARS.charAt(SECURE_RANDOM.nextInt(ALL_TEMP_CHARS.length())));
        }
        Collections.shuffle(chars, SECURE_RANDOM);
        StringBuilder sb = new StringBuilder(chars.size());
        chars.forEach(sb::append);
        return sb.toString();
    }
}
