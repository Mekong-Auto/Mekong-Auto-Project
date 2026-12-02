package com.mekong.sales;

import com.mekong.sales.dto.request.PromotionListRequest;
import com.mekong.sales.entity.PromotionStatus;
import com.mekong.sales.repository.PromotionRepository;
import com.mekong.sales.repository.PromotionSpecifications;
import jakarta.persistence.LockModeType;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.data.jpa.repository.Lock;
import static org.assertj.core.api.Assertions.assertThat;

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
    void specificationBuildsFilterForStatusActiveOnlyAndSearchQuery() {
        var req = new PromotionListRequest();
        req.setStatus(PromotionStatus.ACTIVE);
        req.setActiveOnly("true");
        req.setQ("HEV_100%");
        assertThat(PromotionSpecifications.filter(req)).isNotNull();
    }
}
