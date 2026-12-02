package com.mekong.sales;

import com.mekong.sales.dto.request.PromotionListRequest;
import com.mekong.sales.entity.PromotionStatus;
import com.mekong.sales.repository.PromotionRepository;
import com.mekong.sales.repository.PromotionSpecifications;
import jakarta.persistence.LockModeType;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Path;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.data.jpa.repository.Lock;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PromotionRepositoryTest {

    @Test
    void lockByIdUsesPessimisticWrite() throws NoSuchMethodException {
        Lock lock = PromotionRepository.class
                .getMethod("lockById", UUID.class)
                .getAnnotation(Lock.class);
        assertThat(lock).isNotNull();
        assertThat(lock.value()).isEqualTo(LockModeType.PESSIMISTIC_WRITE);
    }

    @Test
    @SuppressWarnings({"unchecked", "rawtypes"})
    void specificationUsesCallerTimestampForHalfOpenWindow() {
        OffsetDateTime callerNow = OffsetDateTime.parse("2026-06-01T00:00:00Z");
        var req = new PromotionListRequest();
        req.setStatus(PromotionStatus.ACTIVE);
        req.setActiveOnly("true");
        req.setQ("HEV_100%");

        Root root = mock(Root.class);
        CriteriaQuery query = mock(CriteriaQuery.class);
        CriteriaBuilder builder = mock(CriteriaBuilder.class);
        Path statusPath = mock(Path.class);
        Path startAtPath = mock(Path.class);
        Path endAtPath = mock(Path.class);
        Path codePath = mock(Path.class);
        Path namePath = mock(Path.class);
        Predicate pred = mock(Predicate.class);

        when(root.get("status")).thenReturn(statusPath);
        when(root.get("startAt")).thenReturn(startAtPath);
        when(root.get("endAt")).thenReturn(endAtPath);
        when(root.get("promotionCode")).thenReturn(codePath);
        when(root.get("promotionName")).thenReturn(namePath);
        when(builder.equal(any(), any())).thenReturn(pred);
        when(builder.lessThanOrEqualTo(any(), any(OffsetDateTime.class))).thenReturn(pred);
        when(builder.greaterThan(any(), any(OffsetDateTime.class))).thenReturn(pred);
        when(builder.and(any(Predicate[].class))).thenReturn(pred);
        when(builder.and(any(), any(), any())).thenReturn(pred);
        when(builder.lower(any())).thenReturn(codePath);
        when(builder.like(any(), any(String.class), any(Character.class))).thenReturn(pred);
        when(builder.or(any(), any())).thenReturn(pred);

        PromotionSpecifications.filter(req, callerNow).toPredicate(root, query, builder);

        // Half-open [startAt, endAt): startAt <= callerNow AND endAt > callerNow
        verify(builder).lessThanOrEqualTo(startAtPath, callerNow);
        verify(builder).greaterThan(endAtPath, callerNow);

        var activeOnlyReq = new PromotionListRequest();
        activeOnlyReq.setActiveOnly("true");
        assertThatThrownBy(() -> PromotionSpecifications.filter(activeOnlyReq, null).toPredicate(root, query, builder))
                .isInstanceOf(NullPointerException.class);
    }
}
