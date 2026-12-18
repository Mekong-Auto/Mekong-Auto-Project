package com.mekong.sales.util;

import static org.assertj.core.api.Assertions.assertThat;

import com.mekong.sales.util.PreDeliveryWorkItemsHasher.WorkItemHashInput;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class PreDeliveryWorkItemsHasherTest {

    private static final UUID REQUEST_ID = UUID.fromString("550e8400-e29b-41d4-a716-446655440001");
    private static final UUID CONTRACT_ID = UUID.fromString("550e8400-e29b-41d4-a716-446655440002");
    private static final UUID ITEM_1 = UUID.fromString("550e8400-e29b-41d4-a716-446655440010");
    private static final UUID ITEM_2 = UUID.fromString("550e8400-e29b-41d4-a716-446655440011");
    private static final String EXPECTED_DIGEST =
            "sha256:8efc38174160751765b4bdec7b941b09ec3d24dc4c76df2bddefcd8b64e1cea2";

    @Test
    void producesFixedCanonicalDigestAcrossItemOrderAndWhitespace() {
        List<WorkItemHashInput> ordered = List.of(
                new WorkItemHashInput(ITEM_1, "ACC-CAM-001", 1, true),
                new WorkItemHashInput(ITEM_2, "ACC-MAT-002", 2, false));

        List<WorkItemHashInput> reorderedWithWhitespace = List.of(
                new WorkItemHashInput(ITEM_2, "  ACC-MAT-002 ", 2, false),
                new WorkItemHashInput(ITEM_1, "ACC-CAM-001", 1, true));

        String digest1 = PreDeliveryWorkItemsHasher.hash(REQUEST_ID, 1, CONTRACT_ID, "RL4BZ3CDX00000001", ordered);
        String digest2 = PreDeliveryWorkItemsHasher.hash(
                REQUEST_ID, 1, CONTRACT_ID, " rl4bz3cdx00000001 ", reorderedWithWhitespace);

        assertThat(digest1).isEqualTo(EXPECTED_DIGEST);
        assertThat(digest2).isEqualTo(EXPECTED_DIGEST);
    }

    @Test
    void changesDigestWhenScopeVersionQuantityOrMandatoryChanges() {
        List<WorkItemHashInput> base = List.of(
                new WorkItemHashInput(ITEM_1, "ACC-CAM-001", 1, true),
                new WorkItemHashInput(ITEM_2, "ACC-MAT-002", 2, false));

        assertThat(PreDeliveryWorkItemsHasher.hash(REQUEST_ID, 2, CONTRACT_ID, "RL4BZ3CDX00000001", base))
                .isNotEqualTo(EXPECTED_DIGEST);

        List<WorkItemHashInput> changedQty = List.of(
                new WorkItemHashInput(ITEM_1, "ACC-CAM-001", 2, true),
                new WorkItemHashInput(ITEM_2, "ACC-MAT-002", 2, false));
        assertThat(PreDeliveryWorkItemsHasher.hash(REQUEST_ID, 1, CONTRACT_ID, "RL4BZ3CDX00000001", changedQty))
                .isNotEqualTo(EXPECTED_DIGEST);

        List<WorkItemHashInput> changedMandatory = List.of(
                new WorkItemHashInput(ITEM_1, "ACC-CAM-001", 1, false),
                new WorkItemHashInput(ITEM_2, "ACC-MAT-002", 2, false));
        assertThat(PreDeliveryWorkItemsHasher.hash(REQUEST_ID, 1, CONTRACT_ID, "RL4BZ3CDX00000001", changedMandatory))
                .isNotEqualTo(EXPECTED_DIGEST);
    }
}
