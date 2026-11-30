package com.mekong.identity.service;

import com.mekong.identity.dto.PortalType;
import com.mekong.identity.entity.RefreshTokenEntity;
import com.mekong.identity.repository.RefreshTokenRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RefreshTokenServiceTest {

    @Mock
    private RefreshTokenRepository repository;

    private RefreshTokenService service;

    @BeforeEach
    void setUp() {
        service = new RefreshTokenService(repository);
        ReflectionTestUtils.setField(service, "refreshTokenTtlSeconds", 604800L);
    }

    @Test
    void issueStoresOnlySha256Hash() {
        UUID userId = UUID.randomUUID();
        String rawToken = service.issue(userId, PortalType.CUSTOMER, "127.0.0.1", "JUnit");

        ArgumentCaptor<RefreshTokenEntity> captor = ArgumentCaptor.forClass(RefreshTokenEntity.class);
        verify(repository).save(captor.capture());
        RefreshTokenEntity stored = captor.getValue();

        assertThat(rawToken).doesNotContain(stored.getTokenHash());
        assertThat(stored.getTokenHash()).hasSize(64).matches("[0-9a-f]{64}");
        assertThat(stored.getUserId()).isEqualTo(userId);
        assertThat(stored.getPortalType()).isEqualTo("CUSTOMER");
        assertThat(stored.getExpiresAt()).isAfter(stored.getCreatedAt());
    }

    @Test
    void rotateRevokesCurrentTokenAndIssuesReplacement() {
        UUID userId = UUID.randomUUID();
        RefreshTokenEntity current = token(userId, null);
        when(repository.findByTokenHash(any())).thenReturn(Optional.of(current));

        RefreshTokenService.RotatedRefreshToken rotated = service.rotate(
                "current-raw-token",
                PortalType.INTERNAL,
                "127.0.0.1",
                "JUnit"
        );

        assertThat(current.getRevokedAt()).isNotNull();
        assertThat(rotated.userId()).isEqualTo(userId);
        assertThat(rotated.rawToken()).isNotBlank().isNotEqualTo("current-raw-token");
        verify(repository, atLeastOnce()).save(any());
    }

    @Test
    void rotateRejectsAlreadyRevokedToken() {
        RefreshTokenEntity revoked = token(UUID.randomUUID(), OffsetDateTime.now(ZoneOffset.UTC));
        when(repository.findByTokenHash(any())).thenReturn(Optional.of(revoked));

        assertThatThrownBy(() -> service.rotate(
                "replayed-token",
                PortalType.INTERNAL,
                "127.0.0.1",
                "JUnit"
        ))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(error -> assertThat(((ResponseStatusException) error).getStatusCode().value()).isEqualTo(401));
    }

    private RefreshTokenEntity token(UUID userId, OffsetDateTime revokedAt) {
        RefreshTokenEntity token = new RefreshTokenEntity();
        token.setTokenId(UUID.randomUUID());
        token.setUserId(userId);
        token.setTokenHash("0".repeat(64));
        token.setPortalType("INTERNAL");
        token.setCreatedAt(OffsetDateTime.now(ZoneOffset.UTC).minusMinutes(1));
        token.setExpiresAt(OffsetDateTime.now(ZoneOffset.UTC).plusDays(1));
        token.setRevokedAt(revokedAt);
        return token;
    }
}
