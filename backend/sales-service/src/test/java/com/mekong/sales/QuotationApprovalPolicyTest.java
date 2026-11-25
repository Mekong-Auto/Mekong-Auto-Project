package com.mekong.sales;

import com.mekong.sales.entity.QuotationApprovalStatus;
import com.mekong.sales.exception.QuotationException;
import com.mekong.sales.service.QuotationApprovalPolicy;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class QuotationApprovalPolicyTest {
    @Test void allStatesAndActionsAndSelfApprovalPrecedence() {
        UUID owner=UUID.randomUUID(),manager=UUID.randomUUID();
        for(var state:QuotationApprovalStatus.values()) {
            for(boolean required:new boolean[]{false,true}) {
                var target=required?QuotationApprovalStatus.PENDING:QuotationApprovalStatus.APPROVED;
                if(state==QuotationApprovalStatus.DRAFT) assertThat(QuotationApprovalPolicy.submit(state,required)).isEqualTo(target);
                else assertThatThrownBy(()->QuotationApprovalPolicy.submit(state,required)).isInstanceOfSatisfying(QuotationException.class,
                        e->{assertThat(e.getCode()).isEqualTo("QUOTATION_STATUS_TRANSITION_INVALID");assertThat(e.getDetails()).containsEntry("from",state.name()).containsEntry("to",target.name());});
            }
            for(var target:new QuotationApprovalStatus[]{QuotationApprovalStatus.APPROVED,QuotationApprovalStatus.REJECTED}) {
                if(state==QuotationApprovalStatus.PENDING) {
                    assertThatCode(()->QuotationApprovalPolicy.decide(state,target,owner,manager)).doesNotThrowAnyException();
                    assertThatThrownBy(()->QuotationApprovalPolicy.decide(state,target,owner,owner)).isInstanceOfSatisfying(QuotationException.class,
                            e->assertThat(e.getCode()).isEqualTo("QUOTATION_SELF_APPROVAL_NOT_ALLOWED"));
                } else assertThatThrownBy(()->QuotationApprovalPolicy.decide(state,target,owner,owner)).isInstanceOfSatisfying(QuotationException.class,
                        e->assertThat(e.getCode()).isEqualTo("QUOTATION_STATUS_TRANSITION_INVALID"));
            }
        }
    }
}
