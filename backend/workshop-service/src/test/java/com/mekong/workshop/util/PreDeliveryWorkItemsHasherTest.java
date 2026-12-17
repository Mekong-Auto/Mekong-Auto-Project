package com.mekong.workshop.util;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

class PreDeliveryWorkItemsHasherTest {
    @Test
    void matchesSalesCanonicalJsonAndSha256VectorRegardlessOfItemOrder() {
        UUID requestId = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID contractId = UUID.fromString("00000000-0000-0000-0000-000000000002");
        UUID itemOne = UUID.fromString("00000000-0000-0000-0000-000000000003");
        UUID itemTwo = UUID.fromString("00000000-0000-0000-0000-000000000004");
        List<PreDeliveryWorkItemsHasher.WorkItemHashInput> items = List.of(
                new PreDeliveryWorkItemsHasher.WorkItemHashInput(itemTwo, " PT-2 ", 1, false),
                new PreDeliveryWorkItemsHasher.WorkItemHashInput(itemOne, "PT-1", 2, true));

        assertEquals(
                "{\"contractId\":\"00000000-0000-0000-0000-000000000002\","
                        + "\"items\":[{\"mandatoryBeforeHandover\":true,\"partNumber\":\"PT-1\","
                        + "\"quantityRequested\":2,\"salesItemId\":\"00000000-0000-0000-0000-000000000003\"},"
                        + "{\"mandatoryBeforeHandover\":false,\"partNumber\":\"PT-2\","
                        + "\"quantityRequested\":1,\"salesItemId\":\"00000000-0000-0000-0000-000000000004\"}],"
                        + "\"requestVersion\":1,\"salesRequestId\":\"00000000-0000-0000-0000-000000000001\","
                        + "\"vin\":\"VIN123\"}",
                PreDeliveryWorkItemsHasher.canonicalJson(requestId, 1, contractId, " vin123 ", items));
        assertEquals("sha256:c2f7ebec7d084a7dfd4e41bd84ca66e5ad6d5d5b02c8488166f9ab98b5617a64",
                PreDeliveryWorkItemsHasher.hash(requestId, 1, contractId, " vin123 ", items));
    }
}
