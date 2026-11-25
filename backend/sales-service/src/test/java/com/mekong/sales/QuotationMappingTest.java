package com.mekong.sales;

import com.mekong.sales.entity.SalesQuotation;
import jakarta.persistence.Column;
import org.hibernate.annotations.Generated;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class QuotationMappingTest {
    @Test void timestampsAreDatabaseOwned() throws Exception {
        var created=SalesQuotation.class.getDeclaredField("createdAt");
        var updated=SalesQuotation.class.getDeclaredField("updatedAt");
        assertThat(created.getAnnotation(Column.class).insertable()).isFalse();
        assertThat(created.getAnnotation(Column.class).updatable()).isFalse();
        assertThat(created.getAnnotation(Generated.class)).isNotNull();
        assertThat(updated.getAnnotation(Column.class).insertable()).isFalse();
        assertThat(updated.getAnnotation(Column.class).updatable()).isFalse();
        assertThat(updated.getAnnotation(Generated.class)).isNull();
    }
}
