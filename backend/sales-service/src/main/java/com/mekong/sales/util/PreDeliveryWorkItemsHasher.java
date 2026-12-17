package com.mekong.sales.util;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;
import java.util.UUID;

/**
 * Canonical SHA-256 work-items hash for pre-delivery accessory requests.
 * Agent 2 owns this standard; Agent 1 reuses it directly without duplicating hash logic.
 */
public final class PreDeliveryWorkItemsHasher {
    private static final ObjectMapper CANONICAL_MAPPER = new ObjectMapper()
            .configure(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS, true);

    private PreDeliveryWorkItemsHasher() {
    }

    public record WorkItemHashInput(
            UUID salesItemId,
            String partNumber,
            int quantityRequested,
            boolean mandatoryBeforeHandover
    ) {
    }

    public static String canonicalJson(
            UUID salesRequestId,
            int requestVersion,
            UUID contractId,
            String vin,
            List<WorkItemHashInput> items) {
        Objects.requireNonNull(salesRequestId, "salesRequestId is required");
        Objects.requireNonNull(contractId, "contractId is required");
        if (requestVersion < 1) {
            throw new IllegalArgumentException("requestVersion must be >= 1");
        }
        if (vin == null || vin.isBlank()) {
            throw new IllegalArgumentException("vin is required");
        }
        if (items == null || items.isEmpty()) {
            throw new IllegalArgumentException("items must not be empty");
        }

        List<WorkItemHashInput> sortedItems = new ArrayList<>(items);
        sortedItems.sort(Comparator.comparing(item -> {
            Objects.requireNonNull(item.salesItemId(), "salesItemId is required");
            return item.salesItemId().toString().toLowerCase(Locale.ROOT);
        }));

        List<Map<String, Object>> normalizedItems = new ArrayList<>(sortedItems.size());
        for (WorkItemHashInput item : sortedItems) {
            if (item.partNumber() == null || item.partNumber().isBlank()) {
                throw new IllegalArgumentException("partNumber is required");
            }
            if (item.quantityRequested() < 1) {
                throw new IllegalArgumentException("quantityRequested must be >= 1");
            }
            Map<String, Object> itemMap = new TreeMap<>();
            itemMap.put("mandatoryBeforeHandover", item.mandatoryBeforeHandover());
            itemMap.put("partNumber", item.partNumber().strip());
            itemMap.put("quantityRequested", item.quantityRequested());
            itemMap.put("salesItemId", item.salesItemId().toString().toLowerCase(Locale.ROOT));
            normalizedItems.add(itemMap);
        }

        Map<String, Object> root = new TreeMap<>();
        root.put("contractId", contractId.toString().toLowerCase(Locale.ROOT));
        root.put("items", normalizedItems);
        root.put("requestVersion", requestVersion);
        root.put("salesRequestId", salesRequestId.toString().toLowerCase(Locale.ROOT));
        root.put("vin", vin.strip().toUpperCase(Locale.ROOT));

        try {
            return CANONICAL_MAPPER.writeValueAsString(root);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize canonical work-items payload", ex);
        }
    }

    public static String hash(
            UUID salesRequestId,
            int requestVersion,
            UUID contractId,
            String vin,
            List<WorkItemHashInput> items) {
        String canonical = canonicalJson(salesRequestId, requestVersion, contractId, vin, items);
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(canonical.getBytes(StandardCharsets.UTF_8));
            return "sha256:" + HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
        }
    }
}
