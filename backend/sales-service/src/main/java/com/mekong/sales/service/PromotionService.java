package com.mekong.sales.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.mekong.sales.dto.request.CreatePromotionRequest;
import com.mekong.sales.dto.request.PatchPromotionRequest;
import com.mekong.sales.dto.request.PromotionListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.dto.response.PromotionResponse;
import com.mekong.sales.entity.Promotion;
import com.mekong.sales.entity.PromotionDiscountType;
import com.mekong.sales.entity.PromotionStatus;
import com.mekong.sales.exception.PromotionException;
import com.mekong.sales.mapper.PromotionMapper;
import com.mekong.sales.repository.PromotionRepository;
import com.mekong.sales.repository.PromotionSpecifications;
import com.mekong.sales.security.CurrentActorProvider;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PromotionService {
    private static final BigDecimal ONE_HUNDRED = new BigDecimal("100.00");

    private final PromotionRepository promotions;
    private final PromotionMapper mapper;
    private final PromotionEligibilityPolicy eligibility;
    private final CurrentActorProvider actors;
    private final Clock clock;
    private final EntityManager entityManager;

    public PromotionService(
            PromotionRepository promotions,
            PromotionMapper mapper,
            PromotionEligibilityPolicy eligibility,
            CurrentActorProvider actors,
            Clock clock,
            EntityManager entityManager) {
        this.promotions = promotions;
        this.mapper = mapper;
        this.eligibility = eligibility;
        this.actors = actors;
        this.clock = clock;
        this.entityManager = entityManager;
    }

    @Transactional(readOnly = true)
    public ApiResponse<List<PromotionResponse>> list(PromotionListRequest request) {
        var page = promotions.findAll(PromotionSpecifications.filter(request, now()), request.pageable());
        return new ApiResponse<>(
                page.getContent().stream().map(mapper::response).toList(),
                null,
                new PaginationMeta(page.getNumber() + 1, page.getSize(), page.getTotalElements(), page.getTotalPages()));
    }

    @Transactional(readOnly = true)
    public PromotionResponse get(UUID id) {
        return mapper.response(promotions.findById(id)
                .orElseThrow(() -> new PromotionException(404, "PROMOTION_NOT_FOUND")));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PromotionResponse create(CreatePromotionRequest request) {
        validateWindow(request.getStartAt(), request.getEndAt());
        validateDiscountValue(request.getDiscountType(), request.getDiscountValue());
        eligibility.validateTerms(request.getTerms());
        if (promotions.existsByPromotionCode(request.getPromotionCode())) {
            throw new PromotionException(409, "PROMOTION_CODE_ALREADY_EXISTS");
        }
        var promotion = new Promotion();
        promotion.setPromotionCode(request.getPromotionCode());
        promotion.setPromotionName(request.getPromotionName());
        promotion.setDescription(request.getDescription());
        promotion.setDiscountType(request.getDiscountType());
        promotion.setDiscountValue(request.getDiscountValue());
        promotion.setStartAt(request.getStartAt());
        promotion.setEndAt(request.getEndAt());
        promotion.setTerms(request.getTerms());
        promotion.setStatus(PromotionStatus.DRAFT);
        promotion.setCreatedBy(actors.current().userId());
        try {
            return save(promotion);
        } catch (RuntimeException exception) {
            if (isCodeUniqueViolation(exception)) {
                throw new PromotionException(409, "PROMOTION_CODE_ALREADY_EXISTS");
            }
            throw exception;
        }
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PromotionResponse patch(UUID id, PatchPromotionRequest request) {
        Promotion promotion = lock(id);
        if (promotion.getStatus() != PromotionStatus.DRAFT) {
            throw new PromotionException(422, "PROMOTION_NOT_EDITABLE");
        }
        if (request.isEmpty()) {
            return mapper.response(promotion);
        }
        String name = request.hasField("promotionName") ? request.getPromotionName() : promotion.getPromotionName();
        String description = request.hasField("description") ? request.getDescription() : promotion.getDescription();
        PromotionDiscountType type = request.hasField("discountType") ? request.getDiscountType() : promotion.getDiscountType();
        BigDecimal value = request.hasField("discountValue") ? request.getDiscountValue() : promotion.getDiscountValue();
        OffsetDateTime startAt = request.hasField("startAt") ? request.getStartAt() : promotion.getStartAt();
        OffsetDateTime endAt = request.hasField("endAt") ? request.getEndAt() : promotion.getEndAt();
        JsonNode terms = request.hasField("terms") ? request.getTerms() : promotion.getTerms();

        boolean changed = !Objects.equals(name, promotion.getPromotionName())
                || !Objects.equals(description, promotion.getDescription())
                || type != promotion.getDiscountType()
                || value.compareTo(promotion.getDiscountValue()) != 0
                || !sameInstant(startAt, promotion.getStartAt())
                || !sameInstant(endAt, promotion.getEndAt())
                || !Objects.equals(terms, promotion.getTerms());
        if (!changed) {
            return mapper.response(promotion);
        }

        validateWindow(startAt, endAt);
        validateDiscountValue(type, value);
        eligibility.validateTerms(terms);

        promotion.setPromotionName(name);
        promotion.setDescription(description);
        promotion.setDiscountType(type);
        promotion.setDiscountValue(value);
        promotion.setStartAt(startAt);
        promotion.setEndAt(endAt);
        promotion.setTerms(terms);
        return save(promotion);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PromotionResponse activate(UUID id) {
        Promotion promotion = lock(id);
        OffsetDateTime now = now();
        if (promotion.getStatus() == PromotionStatus.EXPIRED || !promotion.getEndAt().isAfter(now)) {
            throw new PromotionException(422, "PROMOTION_EXPIRED");
        }
        if (promotion.getStatus() == PromotionStatus.ACTIVE) {
            return mapper.response(promotion);
        }
        if (promotion.getStatus() != PromotionStatus.DRAFT && promotion.getStatus() != PromotionStatus.PAUSED) {
            throw new PromotionException(422, "INVALID_PROMOTION_STATE");
        }
        promotion.setStatus(PromotionStatus.ACTIVE);
        return save(promotion);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PromotionResponse pause(UUID id) {
        Promotion promotion = lock(id);
        if (promotion.getStatus() == PromotionStatus.PAUSED) {
            return mapper.response(promotion);
        }
        if (promotion.getStatus() != PromotionStatus.ACTIVE) {
            throw new PromotionException(422, "INVALID_PROMOTION_STATE");
        }
        promotion.setStatus(PromotionStatus.PAUSED);
        return save(promotion);
    }

    private Promotion lock(UUID id) {
        return promotions.lockById(id)
                .orElseThrow(() -> new PromotionException(404, "PROMOTION_NOT_FOUND"));
    }

    private PromotionResponse save(Promotion promotion) {
        Promotion saved = promotions.saveAndFlush(promotion);
        entityManager.refresh(saved);
        return mapper.response(saved);
    }

    private static void validateWindow(OffsetDateTime startAt, OffsetDateTime endAt) {
        if (startAt == null || endAt == null || !endAt.isAfter(startAt)) {
            throw new PromotionException(422, "INVALID_PROMOTION_WINDOW");
        }
    }

    private static void validateDiscountValue(PromotionDiscountType type, BigDecimal value) {
        if (value == null || value.signum() < 0) {
            throw new PromotionException(400, "INVALID_REQUEST");
        }
        if (type == PromotionDiscountType.PERCENT && value.compareTo(ONE_HUNDRED) > 0) {
            throw new PromotionException(422, "INVALID_DISCOUNT_PERCENT");
        }
    }

    private static boolean sameInstant(OffsetDateTime first, OffsetDateTime second) {
        return first == null ? second == null : second != null && first.isEqual(second);
    }

    private OffsetDateTime now() {
        return OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }

    private static boolean isCodeUniqueViolation(Throwable failure) {
        for (Throwable current = failure; current != null; current = current.getCause()) {
            if (current instanceof ConstraintViolationException cve
                    && "promotions_promotion_code_key".equals(cve.getConstraintName())) {
                return true;
            }
        }
        return false;
    }
}
