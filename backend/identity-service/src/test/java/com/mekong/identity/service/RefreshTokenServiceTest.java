package com.mekong.identity.service;

import com.mekong.identity.dto.PortalType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.HashOperations;
import org.springframework.data.redis.core.SetOperations;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RefreshTokenServiceTest {

    @Mock
    private StringRedisTemplate redisTemplate;
    @Mock
    private HashOperations<String, Object, Object> hashOps;
    @Mock
    private SetOperations<String, String> setOps;
    @Mock
    private ValueOperations<String, String> valueOps;

    private RefreshTokenService service;

    @BeforeEach
    void setUp() {
        lenient().when(redisTemplate.opsForHash()).thenReturn(hashOps);
        lenient().when(redisTemplate.opsForSet()).thenReturn(setOps);
        lenient().when(redisTemplate.opsForValue()).thenReturn(valueOps);
        service = new RefreshTokenService(redisTemplate);
        ReflectionTestUtils.setField(service, "refreshTokenTtlSeconds", 604800L);
        ReflectionTestUtils.setField(service, "rememberMeTtlSeconds", 2592000L);
    }

    @Test
    void createSessionStoresHashedTokenInRedisAndRespectsRememberMe() {
        UUID userId = UUID.randomUUID();
        RefreshTokenService.IssuedSession session = service.createSession(
                userId, PortalType.CUSTOMER, "127.0.0.1", "Mozilla/5.0 Chrome/120", true
        );

        assertThat(session.sessionId()).isNotBlank();
        assertThat(session.rawRefreshToken()).isNotBlank();
        assertThat(session.ttlSeconds()).isEqualTo(2592000L);
        verify(hashOps, atLeast(2)).putAll(anyString(), anyMap());
        verify(setOps).add("auth:user_sessions:" + userId, session.sessionId());
    }

    @Test
    void rotateIssuesReplacementAndMarksOldTokenAsUsed() {
        UUID userId = UUID.randomUUID();
        when(valueOps.get(startsWith("auth:refresh_used:"))).thenReturn(null);
        when(hashOps.entries(startsWith("auth:refresh:"))).thenReturn(Map.of(
                "userId", userId.toString(),
                "sessionId", "sid-1",
                "portalType", "CUSTOMER"
        ));
        when(redisTemplate.hasKey("auth:session:sid-1")).thenReturn(true);
        when(hashOps.get("auth:session:sid-1", "ttlSeconds")).thenReturn("604800");

        RefreshTokenService.RotatedSession rotated = service.rotate("old-token", PortalType.CUSTOMER);

        assertThat(rotated.userId()).isEqualTo(userId);
        assertThat(rotated.sessionId()).isEqualTo("sid-1");
        assertThat(rotated.rawRefreshToken()).isNotBlank().isNotEqualTo("old-token");
        verify(valueOps).set(startsWith("auth:refresh_used:"), eq(userId.toString()), any(Duration.class));
    }

    @Test
    void rotateDetectsReuseAndRevokesAllUserSessions() {
        UUID userId = UUID.randomUUID();
        when(valueOps.get(startsWith("auth:refresh_used:"))).thenReturn(userId.toString());
        when(setOps.members("auth:user_sessions:" + userId)).thenReturn(Set.of("sid-1"));

        assertThatThrownBy(() -> service.rotate("replayed-token", PortalType.CUSTOMER))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(error -> assertThat(((ResponseStatusException) error).getStatusCode().value()).isEqualTo(401));

        verify(valueOps).set(eq("auth:session_revoked:sid-1"), eq("1"), any(Duration.class));
        verify(valueOps).set(eq("auth:user_revoked_before:" + userId), anyString(), any(Duration.class));
    }
}
