package com.mekong.sales.repository;

import com.mekong.sales.dto.request.QuotationListRequest;
import com.mekong.sales.entity.*;
import jakarta.persistence.criteria.*;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.*;

class QuotationSpecificationsTest {
    @Test @SuppressWarnings("unchecked") void allFiltersAndForcedOwnerCannotBeOverridden() {
        Root<SalesQuotation> root=mock(Root.class);CriteriaBuilder builder=mock(CriteriaBuilder.class);Path<Object> ownerPath=mock(Path.class);
        when(root.get("salesStaffId")).thenReturn(ownerPath);UUID owner=UUID.randomUUID(),supplied=UUID.randomUUID();
        var request=new QuotationListRequest();request.setSalesStaffId(supplied.toString());request.setLeadId(UUID.randomUUID().toString());
        request.setVariantId(1);request.setApprovalStatus(QuotationApprovalStatus.DRAFT);request.setRequiresManagerApproval("false");
        QuotationSpecifications.filter(request,owner).toPredicate(root,null,builder);
        verify(builder).equal(ownerPath,owner);verify(builder,never()).equal(ownerPath,supplied);
        verify(root).get("leadId");verify(root).get("variantId");verify(root).get("approvalStatus");verify(root).get("requiresManagerApproval");
    }
    @Test void sortAndLockedOwnerQueryAreStableAndScoped() throws Exception {
        var request=new QuotationListRequest();assertThat(request.pageable().getPageNumber()).isZero();
        assertThat(request.pageable().getSort().getOrderFor("id").isAscending()).isTrue();
        request.setSort("totalAmount,desc");assertThat(request.pageable().getSort().getOrderFor("totalAmount").isDescending()).isTrue();
        assertThat(request.pageable().getSort().getOrderFor("id").isAscending()).isTrue();
        var method=QuotationRepository.class.getMethod("lockByIdAndOwner",UUID.class,UUID.class);
        assertThat(method.getAnnotation(org.springframework.data.jpa.repository.Lock.class).value()).isEqualTo(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        assertThat(method.getAnnotation(org.springframework.data.jpa.repository.Query.class).value()).contains("q.id = :id","q.salesStaffId = :owner");
    }
}
