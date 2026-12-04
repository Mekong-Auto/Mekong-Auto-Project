package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mekong.sales.dto.request.CreatePromotionRequest;
import com.mekong.sales.dto.request.PatchPromotionRequest;
import com.mekong.sales.entity.Promotion;
import com.mekong.sales.entity.PromotionDiscountType;
import com.mekong.sales.entity.PromotionStatus;
import com.mekong.sales.exception.PromotionException;
import com.mekong.sales.mapper.PromotionMapper;
import com.mekong.sales.repository.PromotionRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.PromotionEligibilityPolicy;
import com.mekong.sales.service.PromotionService;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class PromotionServiceTest {
    private final PromotionRepository promotions = mock(PromotionRepository.class);
    private final PromotionEligibilityPolicy eligibility = new PromotionEligibilityPolicy();
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-01T10:00:00Z"), ZoneOffset.UTC);
    private final EntityManager entityManager = mock(EntityManager.class);
    private final PromotionService service = new PromotionService(
            promotions, new PromotionMapper(), eligibility, actors, clock, entityManager);
    private final ObjectMapper mapper = new ObjectMapper();
    private final UUID managerId = UUID.randomUUID();
    private final UUID promoId = UUID.randomUUID();
    private ObjectNode validTerms;

    @BeforeEach
    void setup() {
        when(actors.current()).thenReturn(new CurrentActor(managerId, Set.of("SALES_MANAGER")));
        validTerms = mapper.createObjectNode();
        validTerms.put("schema_version", 1);
        validTerms.putArray("applicable_variants").add(1);
        validTerms.putArray("applicable_models").add("COROLLA-CROSS");
        when(promotions.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void createAlwaysStartsInDraft() throws Exception {
        String json = """
                {
                  "promotionCode": "TET-2027",
                  "promotionName": "Tet Promo",
                  "discountType": "AMOUNT",
                  "discountValue": 10000000,
                  "startAt": "2026-12-01T00:00:00Z",
                  "endAt": "2026-12-31T23:59:59Z",
                  "terms": {"schema_version": 1, "applicable_variants": [1]}
                }
                """;
        CreatePromotionRequest req = mapper.readValue(json, CreatePromotionRequest.class);
        var res = service.create(req);
        assertThat(res.status()).isEqualTo(PromotionStatus.DRAFT);
        assertThat(res.createdBy()).isEqualTo(managerId);
    }

    @Test
    void createRejectsStatusFieldInRequest() {
        String json = """
                {
                  "promotionCode": "TET-2027",
                  "promotionName": "Tet Promo",
                  "discountType": "AMOUNT",
                  "discountValue": 10000000,
                  "startAt": "2026-12-01T00:00:00Z",
                  "endAt": "2026-12-31T23:59:59Z",
                  "terms": {"schema_version": 1, "applicable_variants": [1]},
                  "status": "ACTIVE"
                }
                """;
        assertThatThrownBy(() -> mapper.readValue(json, CreatePromotionRequest.class))
                .isInstanceOf(Exception.class);
    }

    @Test
    void patchNoOpDoesNotSaveAndNonDraftIsRejected() throws Exception {
        Promotion p = buildPromo(PromotionStatus.ACTIVE);
        when(promotions.lockById(promoId)).thenReturn(Optional.of(p));
        PatchPromotionRequest empty = mapper.readValue("{}", PatchPromotionRequest.class);
        assertThatThrownBy(() -> service.patch(promoId, empty))
                .isInstanceOfSatisfying(PromotionException.class, e -> assertThat(e.getCode()).isEqualTo("PROMOTION_NOT_EDITABLE"));

        p.setStatus(PromotionStatus.DRAFT);
        service.patch(promoId, empty);
        verify(promotions, never()).saveAndFlush(any());
    }

    @Test
    void activateAndPauseReplayAreNoOps() {
        Promotion p = buildPromo(PromotionStatus.ACTIVE);
        when(promotions.lockById(promoId)).thenReturn(Optional.of(p));
        assertThat(service.activate(promoId).status()).isEqualTo(PromotionStatus.ACTIVE);
        verify(promotions, never()).saveAndFlush(any());

        p.setStatus(PromotionStatus.PAUSED);
        assertThat(service.pause(promoId).status()).isEqualTo(PromotionStatus.PAUSED);
        verify(promotions, never()).saveAndFlush(any());
    }

    @Test
    void listUsesSingleClockTimestampForFilter() {
        var page = new org.springframework.data.domain.PageImpl<>(java.util.List.of(buildPromo(PromotionStatus.ACTIVE)));
        when(promotions.findAll(any(org.springframework.data.jpa.domain.Specification.class), any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(page);
        var req = new com.mekong.sales.dto.request.PromotionListRequest();
        req.setActiveOnly("true");
        var res = service.list(req);
        assertThat(res.data()).hasSize(1);
        verify(promotions, times(1)).findAll(any(org.springframework.data.jpa.domain.Specification.class), any(org.springframework.data.domain.Pageable.class));
    }

    private Promotion buildPromo(PromotionStatus status) {
        Promotion p = new Promotion();
        org.springframework.test.util.ReflectionTestUtils.setField(p, "id", promoId);
        p.setPromotionCode("PROMO-1");
        p.setPromotionName("Promo 1");
        p.setDiscountType(PromotionDiscountType.AMOUNT);
        p.setDiscountValue(new BigDecimal("5000000.00"));
        p.setStartAt(OffsetDateTime.parse("2026-12-01T00:00:00Z"));
        p.setEndAt(OffsetDateTime.parse("2026-12-31T00:00:00Z"));
        p.setTerms(validTerms);
        p.setStatus(status);
        p.setCreatedBy(managerId);
        return p;
    }
}
