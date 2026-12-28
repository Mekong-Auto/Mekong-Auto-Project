package com.mekong.identity.service;

import com.mekong.identity.dto.admin.*;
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
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminUserServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private AuditLogRepository auditLogRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private RefreshTokenService refreshTokenService;
    @Mock
    private StringRedisTemplate redisTemplate;

    private PasswordPolicyService passwordPolicyService;
    private AdminUserService service;

    @BeforeEach
    void setUp() {
        passwordPolicyService = new PasswordPolicyService();
        service = new AdminUserService(
                userRepository,
                roleRepository,
                auditLogRepository,
                passwordEncoder,
                passwordPolicyService,
                refreshTokenService,
                redisTemplate
        );
    }

    @Test
    void createUserDerivesPortalFromExistingRoleAndRequiresPasswordChange() {
        RoleEntity role = role((short) 4, "ROLE_CAR_SALES_STAFF", "Tư vấn bán xe");
        when(userRepository.existsByUsernameIgnoreCase("sales.staff03")).thenReturn(false);
        when(userRepository.existsByEmailIgnoreCase("sales03@mekongauto.vn")).thenReturn(false);
        when(userRepository.existsByPhone("0901000199")).thenReturn(false);
        when(roleRepository.findByRoleCode("ROLE_CAR_SALES_STAFF")).thenReturn(Optional.of(role));
        when(passwordEncoder.encode(any())).thenReturn("$2a$12$encoded");
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> result = service.createUser(
                new AdminCreateUserRequest(
                        "Nhân viên Mới",
                        "sales.staff03",
                        "sales03@mekongauto.vn",
                        "0901000199",
                        "CAR_SALES_STAFF",
                        "KINH_DOANH",
                        null
                ),
                UUID.randomUUID(),
                "127.0.0.1"
        );

        AdminUserDto dto = (AdminUserDto) result.get("user");
        assertThat(dto.portal()).isEqualTo("STAFF");
        assertThat(dto.userType()).isEqualTo("INTERNAL");
        assertThat(dto.mustChangePassword()).isTrue();
        assertThat(dto.status()).isEqualTo(AdminAccountStatus.ACTIVE);
        assertThat(result.get("temporaryPassword").toString()).hasSize(14);
        verify(auditLogRepository).save(any());
    }

    @Test
    void createUserRejectsUnknownRole() {
        when(userRepository.existsByUsernameIgnoreCase("new.user")).thenReturn(false);
        when(userRepository.existsByEmailIgnoreCase("new@mekongauto.vn")).thenReturn(false);
        when(userRepository.existsByPhone("0901000188")).thenReturn(false);
        when(roleRepository.findByRoleCode("ROLE_SUPER_HACKER")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.createUser(
                new AdminCreateUserRequest("Test", "new.user", "new@mekongauto.vn", "0901000188", "SUPER_HACKER", null, null),
                UUID.randomUUID(),
                "127.0.0.1"
        ))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(e -> assertThat(((ResponseStatusException) e).getStatusCode().value()).isEqualTo(400));
    }

    @Test
    void lockOrDisableProtectsLastActiveSystemAdmin() {
        UUID adminId = UUID.randomUUID();
        UserEntity admin = user(adminId, "admin.system", "INTERNAL", true, role((short) 1, "ROLE_SYSTEM_ADMIN", "Admin"));
        when(userRepository.findById(adminId)).thenReturn(Optional.of(admin));
        when(userRepository.countActiveUsersWithRole("ROLE_SYSTEM_ADMIN")).thenReturn(1L);

        assertThatThrownBy(() -> service.updateStatus(
                adminId,
                new AdminStatusChangeRequest(AdminAccountStatus.DISABLED, "Test disable"),
                UUID.randomUUID(),
                "127.0.0.1"
        ))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(e -> assertThat(((ResponseStatusException) e).getStatusCode().value()).isEqualTo(409));
    }

    @Test
    void resetPasswordSetsMustChangeAndRevokesAllSessions() {
        UUID targetId = UUID.randomUUID();
        UserEntity target = user(targetId, "sales.staff01", "INTERNAL", true, role((short) 4, "ROLE_CAR_SALES_STAFF", "Sales"));
        when(userRepository.findById(targetId)).thenReturn(Optional.of(target));
        when(passwordEncoder.encode(any())).thenReturn("$2a$12$newhash");
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> resp = service.resetPassword(
                targetId,
                new AdminResetPasswordRequest(null, "Quên mật khẩu"),
                UUID.randomUUID(),
                "127.0.0.1"
        );

        assertThat(target.isMustChangePassword()).isTrue();
        assertThat(resp.get("mustChangePassword")).isEqualTo(true);
        verify(refreshTokenService).revokeAllSessions(targetId);
        verify(auditLogRepository).save(any());
    }

    @Test
    void offboardEmployeeDisablesAccountAndPreservesUser() {
        UUID staffId = UUID.randomUUID();
        UserEntity staff = user(staffId, "tech.staff01", "INTERNAL", true, role((short) 7, "ROLE_TECHNICIAN", "KTV"));
        when(userRepository.findById(staffId)).thenReturn(Optional.of(staff));
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        AdminUserDto dto = service.offboardEmployee(
                staffId,
                new AdminOffboardingRequest(LocalDate.of(2026, 12, 23), "Nghỉ việc"),
                UUID.randomUUID(),
                "127.0.0.1"
        );

        assertThat(dto.status()).isEqualTo(AdminAccountStatus.DISABLED);
        assertThat(staff.isActive()).isFalse();
        verify(userRepository, never()).delete(any());
        verify(refreshTokenService).revokeAllSessions(staffId);
        verify(auditLogRepository).save(any());
    }

    private RoleEntity role(Short id, String code, String name) {
        RoleEntity r = new RoleEntity();
        r.setRoleId(id);
        r.setRoleCode(code);
        r.setRoleName(name);
        return r;
    }

    private UserEntity user(UUID id, String username, String userType, boolean active, RoleEntity role) {
        UserEntity u = new UserEntity();
        u.setUserId(id);
        u.setUsername(username);
        u.setFullName("Test User");
        u.setEmail(username + "@mekongauto.vn");
        u.setPhone("0901000100");
        u.setPasswordHash("$2a$12$hash");
        u.setUserType(userType);
        u.setActive(active);
        u.setCreatedAt(LocalDateTime.now());
        u.setUpdatedAt(LocalDateTime.now());
        u.setRoles(new HashSet<>(Set.of(role)));
        return u;
    }
}
