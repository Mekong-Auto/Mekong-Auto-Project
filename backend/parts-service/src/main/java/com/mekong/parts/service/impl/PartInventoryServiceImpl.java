package com.mekong.parts.service.impl;

import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.dto.PartInventoryDTO;
import com.mekong.parts.dto.PartReorderSuggestionDTO;
import com.mekong.parts.dto.StockStatus;
import com.mekong.parts.service.PartInventoryService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Hiện thực hóa nghiệp vụ tra cứu và theo dõi tồn kho phụ tùng.
 */
@Service
@Transactional(readOnly = true)
public class PartInventoryServiceImpl implements PartInventoryService {

    public static final int MAX_PAGE_SIZE = 100;
    public static final String DEFAULT_SORT_PROPERTY = "partNumber";

    public static final Set<String> ALLOWED_SORT_PROPERTIES = Set.of(
            "partNumber", "partName", "warehouseLocation",
            "quantityOnHand", "quantityReserved", "quantityAvailable",
            "retailPrice", "minSafetyStock", "incomingQuantity", "suggestedOrderQuantity"
    );

    @PersistenceContext
    private final EntityManager entityManager;

    public PartInventoryServiceImpl(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Override
    public Page<PartInventoryDTO> getInventory(StockStatus status, String location, String keyword, Pageable pageable) {
        validatePagination(pageable);

        String baseSelect = "SELECT p.part_id, p.part_number, p.part_name, p.unit, p.retail_price, p.min_safety_stock, " +
                "pi.warehouse_location, pi.quantity_on_hand, pi.quantity_reserved, pi.quantity_available " +
                "FROM parts p JOIN part_inventory pi ON p.part_id = pi.part_id WHERE 1=1 ";

        String baseCount = "SELECT count(*) FROM parts p JOIN part_inventory pi ON p.part_id = pi.part_id WHERE 1=1 ";

        StringBuilder filterClause = new StringBuilder();
        Map<String, Object> params = new HashMap<>();

        buildCommonFilters(filterClause, params, keyword, location);

        if (status != null) {
            switch (status) {
                case OUT_OF_STOCK -> filterClause.append("AND (pi.quantity_available <= 0 OR pi.quantity_available IS NULL) ");
                case LOW_STOCK -> filterClause.append("AND pi.quantity_available > 0 AND pi.quantity_available <= p.min_safety_stock ");
                case IN_STOCK -> filterClause.append("AND pi.quantity_available > p.min_safety_stock ");
                case NO_INVENTORY_RECORD -> filterClause.append("AND 1=0 ");
            }
        }

        return executeQuery(baseSelect + filterClause, baseCount + filterClause, params, pageable, DEFAULT_SORT_PROPERTY, Sort.Direction.ASC);
    }

    @Override
    public Page<PartInventoryDTO> getLowStockAlerts(String location, String keyword, Pageable pageable) {
        validatePagination(pageable);

        String baseSelect = "SELECT p.part_id, p.part_number, p.part_name, p.unit, p.retail_price, p.min_safety_stock, " +
                "pi.warehouse_location, pi.quantity_on_hand, pi.quantity_reserved, pi.quantity_available " +
                "FROM parts p JOIN part_inventory pi ON p.part_id = pi.part_id WHERE 1=1 ";

        String baseCount = "SELECT count(*) FROM parts p JOIN part_inventory pi ON p.part_id = pi.part_id WHERE 1=1 ";

        StringBuilder filterClause = new StringBuilder();
        Map<String, Object> params = new HashMap<>();

        buildCommonFilters(filterClause, params, keyword, location);

        // Điều kiện cảnh báo thiếu hụt: tồn khả dụng <= định mức an toàn
        filterClause.append("AND pi.quantity_available <= p.min_safety_stock ");

        return executeQuery(baseSelect + filterClause, baseCount + filterClause, params, pageable, "quantityAvailable", Sort.Direction.ASC);
    }

    @Override
    public Page<PartReorderSuggestionDTO> getReorderSuggestions(String location, String keyword, Boolean onlySuggested, Pageable pageable) {
        validatePagination(pageable);

        String baseSelect = "SELECT p.part_id, p.part_number, p.part_name, p.unit, p.status, " +
                "COALESCE(pi.quantity_on_hand, 0) AS quantity_on_hand, " +
                "COALESCE(pi.quantity_reserved, 0) AS quantity_reserved, " +
                "COALESCE(pi.quantity_available, 0) AS quantity_available, " +
                "COALESCE(p.min_safety_stock, 0) AS min_safety_stock, " +
                "COALESCE(inc.incoming_qty, 0) AS incoming_quantity, " +
                "pi.warehouse_location, " +
                "CASE WHEN p.status = 'DISCONTINUED' THEN 0 " +
                "     ELSE GREATEST(0, GREATEST(0, COALESCE(p.min_safety_stock, 0) - COALESCE(pi.quantity_available, 0)) - COALESCE(inc.incoming_qty, 0)) " +
                "END AS suggested_order_quantity, " +
                "CASE WHEN pi.part_id IS NOT NULL THEN 1 ELSE 0 END AS has_inventory " +
                "FROM parts p " +
                "LEFT JOIN part_inventory pi ON p.part_id = pi.part_id " +
                "LEFT JOIN (" +
                "    SELECT poi.part_id, " +
                "           SUM(GREATEST(0, poi.quantity_ordered - poi.quantity_received)) AS incoming_qty " +
                "    FROM parts_po_items poi " +
                "    JOIN parts_purchase_orders po ON poi.po_id = po.po_id " +
                "    WHERE poi.target_job_card_id IS NULL " +
                "      AND po.order_status IN ('ORDERED_FACTORY', 'IN_TRANSIT') " +
                "    GROUP BY poi.part_id" +
                ") inc ON p.part_id = inc.part_id " +
                "WHERE 1=1 ";

        String baseCount = "SELECT count(*) " +
                "FROM parts p " +
                "LEFT JOIN part_inventory pi ON p.part_id = pi.part_id " +
                "LEFT JOIN (" +
                "    SELECT poi.part_id, " +
                "           SUM(GREATEST(0, poi.quantity_ordered - poi.quantity_received)) AS incoming_qty " +
                "    FROM parts_po_items poi " +
                "    JOIN parts_purchase_orders po ON poi.po_id = po.po_id " +
                "    WHERE poi.target_job_card_id IS NULL " +
                "      AND po.order_status IN ('ORDERED_FACTORY', 'IN_TRANSIT') " +
                "    GROUP BY poi.part_id" +
                ") inc ON p.part_id = inc.part_id " +
                "WHERE 1=1 ";

        StringBuilder filterClause = new StringBuilder();
        Map<String, Object> params = new HashMap<>();

        buildCommonFilters(filterClause, params, keyword, location);

        if (Boolean.TRUE.equals(onlySuggested)) {
            filterClause.append("AND p.status <> 'DISCONTINUED' ");
            filterClause.append("AND GREATEST(0, GREATEST(0, COALESCE(p.min_safety_stock, 0) - COALESCE(pi.quantity_available, 0)) - COALESCE(inc.incoming_qty, 0)) > 0 ");
        }

        return executeReorderQuery(baseSelect + filterClause, baseCount + filterClause, params, pageable, "suggestedOrderQuantity", Sort.Direction.DESC);
    }

    private void buildCommonFilters(StringBuilder filterClause, Map<String, Object> params, String keyword, String location) {
        if (keyword != null && !keyword.trim().isEmpty()) {
            filterClause.append("AND (LOWER(p.part_number) LIKE LOWER(:keyword) OR LOWER(p.part_name) LIKE LOWER(:keyword)) ");
            params.put("keyword", "%" + keyword.trim() + "%");
        }

        if (location != null && !location.trim().isEmpty()) {
            filterClause.append("AND LOWER(pi.warehouse_location) LIKE LOWER(:location) ");
            params.put("location", "%" + location.trim() + "%");
        }
    }

    @SuppressWarnings("unchecked")
    private Page<PartInventoryDTO> executeQuery(String sqlQuery, String countQuery, Map<String, Object> params,
                                                Pageable pageable, String defaultSortProperty, Sort.Direction defaultDirection) {
        Query countQ = entityManager.createNativeQuery(countQuery);
        params.forEach(countQ::setParameter);
        long total = ((Number) countQ.getSingleResult()).longValue();

        if (total == 0) {
            return new PageImpl<>(Collections.emptyList(), pageable, 0);
        }

        String orderByClause = buildOrderByClause(pageable.getSort(), defaultSortProperty, defaultDirection);
        Query dataQ = entityManager.createNativeQuery(sqlQuery + orderByClause);
        params.forEach(dataQ::setParameter);

        dataQ.setFirstResult((int) pageable.getOffset());
        dataQ.setMaxResults(pageable.getPageSize());

        List<Object[]> rows = dataQ.getResultList();
        List<PartInventoryDTO> dtoList = rows.stream().map(this::mapRowToDTO).toList();

        return new PageImpl<>(dtoList, pageable, total);
    }

    @SuppressWarnings("unchecked")
    private Page<PartReorderSuggestionDTO> executeReorderQuery(String sqlQuery, String countQuery, Map<String, Object> params,
                                                              Pageable pageable, String defaultSortProperty, Sort.Direction defaultDirection) {
        Query countQ = entityManager.createNativeQuery(countQuery);
        params.forEach(countQ::setParameter);
        long total = ((Number) countQ.getSingleResult()).longValue();

        if (total == 0) {
            return new PageImpl<>(Collections.emptyList(), pageable, 0);
        }

        String orderByClause = buildOrderByClause(pageable.getSort(), defaultSortProperty, defaultDirection);
        Query dataQ = entityManager.createNativeQuery(sqlQuery + orderByClause);
        params.forEach(dataQ::setParameter);

        dataQ.setFirstResult((int) pageable.getOffset());
        dataQ.setMaxResults(pageable.getPageSize());

        List<Object[]> rows = dataQ.getResultList();
        List<PartReorderSuggestionDTO> dtoList = rows.stream().map(this::mapRowToReorderSuggestionDTO).toList();

        return new PageImpl<>(dtoList, pageable, total);
    }

    private String buildOrderByClause(Sort sort, String defaultSortProperty, Sort.Direction defaultDirection) {
        StringBuilder order = new StringBuilder(" ORDER BY ");
        boolean hasSort = false;
        boolean hasPartNumber = false;

        if (sort != null && sort.isSorted()) {
            for (Sort.Order o : sort) {
                String prop = o.getProperty();
                validateSortProperty(prop);
                String col = mapSortPropertyToColumn(prop);
                String dir = o.isAscending() ? "ASC" : "DESC";
                if (hasSort) {
                    order.append(", ");
                }
                order.append(col).append(" ").append(dir);
                hasSort = true;
                if ("partNumber".equalsIgnoreCase(prop)) {
                    hasPartNumber = true;
                }
            }
        }

        if (!hasSort) {
            String dirStr = defaultDirection == Sort.Direction.DESC ? "DESC" : "ASC";
            order.append(mapSortPropertyToColumn(defaultSortProperty)).append(" ").append(dirStr);
            if (!"partNumber".equalsIgnoreCase(defaultSortProperty)) {
                order.append(", p.part_number ASC");
            }
        } else if (!hasPartNumber) {
            // Luôn đảm bảo thứ tự phân trang ổn định tuyệt đối trên PostgreSQL
            order.append(", p.part_number ASC");
        }

        return order.toString();
    }

    private void validateSortProperty(String property) {
        if (!ALLOWED_SORT_PROPERTIES.contains(property)) {
            throw new IllegalArgumentException(
                    String.format("Trường sắp xếp '%s' không hợp lệ. Các trường cho phép: %s",
                            property, ALLOWED_SORT_PROPERTIES)
            );
        }
    }

    private String mapSortPropertyToColumn(String property) {
        return switch (property) {
            case "partNumber" -> "p.part_number";
            case "partName" -> "p.part_name";
            case "warehouseLocation" -> "pi.warehouse_location";
            case "quantityOnHand" -> "COALESCE(pi.quantity_on_hand, 0)";
            case "quantityReserved" -> "COALESCE(pi.quantity_reserved, 0)";
            case "quantityAvailable" -> "COALESCE(pi.quantity_available, 0)";
            case "retailPrice" -> "p.retail_price";
            case "minSafetyStock" -> "COALESCE(p.min_safety_stock, 0)";
            case "incomingQuantity" -> "incoming_quantity";
            case "suggestedOrderQuantity" -> "suggested_order_quantity";
            default -> throw new IllegalArgumentException("Trường sắp xếp không hợp lệ: " + property);
        };
    }

    private PartInventoryDTO mapRowToDTO(Object[] row) {
        UUID partId = row[0] instanceof UUID u ? u : UUID.fromString(row[0].toString());
        String partNumber = (String) row[1];
        String partName = (String) row[2];
        String unit = (String) row[3];
        BigDecimal retailPrice = (BigDecimal) row[4];
        Integer minSafetyStock = row[5] != null ? ((Number) row[5]).intValue() : 0;
        String warehouseLocation = (String) row[6];
        Integer quantityOnHand = row[7] != null ? ((Number) row[7]).intValue() : 0;
        Integer quantityReserved = row[8] != null ? ((Number) row[8]).intValue() : 0;
        Integer quantityAvailable = row[9] != null ? ((Number) row[9]).intValue() : (quantityOnHand - quantityReserved);

        StockStatus status;
        if (quantityAvailable <= 0) {
            status = StockStatus.OUT_OF_STOCK;
        } else if (quantityAvailable <= minSafetyStock) {
            status = StockStatus.LOW_STOCK;
        } else {
            status = StockStatus.IN_STOCK;
        }

        return PartInventoryDTO.builder()
                .partId(partId)
                .partNumber(partNumber)
                .partName(partName)
                .unit(unit)
                .retailPrice(retailPrice)
                .warehouseLocation(warehouseLocation)
                .quantityOnHand(quantityOnHand)
                .quantityReserved(quantityReserved)
                .quantityAvailable(quantityAvailable)
                .minSafetyStock(minSafetyStock)
                .stockStatus(status)
                .build();
    }

    private PartReorderSuggestionDTO mapRowToReorderSuggestionDTO(Object[] row) {
        UUID partId = row[0] instanceof UUID u ? u : UUID.fromString(row[0].toString());
        String partNumber = (String) row[1];
        String partName = (String) row[2];
        String unit = (String) row[3];
        PartCommercialStatus commercialStatus = row[4] != null ? PartCommercialStatus.valueOf((String) row[4]) : PartCommercialStatus.ACTIVE;
        Integer quantityOnHand = row[5] != null ? ((Number) row[5]).intValue() : 0;
        Integer quantityReserved = row[6] != null ? ((Number) row[6]).intValue() : 0;
        Integer quantityAvailable = row[7] != null ? ((Number) row[7]).intValue() : 0;
        Integer minSafetyStock = row[8] != null ? ((Number) row[8]).intValue() : 0;
        Integer incomingQuantity = row[9] != null ? ((Number) row[9]).intValue() : 0;
        String warehouseLocation = (String) row[10];
        Integer suggestedOrderQuantity = row[11] != null ? ((Number) row[11]).intValue() : 0;
        boolean hasInventory = row[12] != null && ((Number) row[12]).intValue() == 1;

        String reason = determineReorderReason(commercialStatus, hasInventory, quantityAvailable, minSafetyStock, incomingQuantity, suggestedOrderQuantity);

        return PartReorderSuggestionDTO.builder()
                .partId(partId)
                .partNumber(partNumber)
                .partName(partName)
                .unit(unit)
                .commercialStatus(commercialStatus)
                .quantityOnHand(quantityOnHand)
                .quantityReserved(quantityReserved)
                .quantityAvailable(quantityAvailable)
                .minSafetyStock(minSafetyStock)
                .incomingQuantity(incomingQuantity)
                .suggestedOrderQuantity(suggestedOrderQuantity)
                .warehouseLocation(warehouseLocation)
                .reason(reason)
                .build();
    }

    private String determineReorderReason(PartCommercialStatus status, boolean hasInventory,
                                         int quantityAvailable, int minSafetyStock,
                                         int incomingQuantity, int suggestedOrderQuantity) {
        if (status == PartCommercialStatus.DISCONTINUED) {
            return "Phụ tùng đã ngừng kinh doanh (DISCONTINUED), không đề xuất đặt hàng";
        }

        if (!hasInventory) {
            int deficit = minSafetyStock;
            if (deficit <= 0) {
                return "Chưa có bản ghi tồn kho, định mức an toàn bằng 0, không cần đặt hàng";
            }
            if (incomingQuantity >= deficit) {
                return "Chưa có bản ghi tồn kho, nhưng hàng OEM đang về đủ bù định mức an toàn";
            }
            if (incomingQuantity > 0) {
                return "Chưa có bản ghi tồn kho, hàng OEM đang về chỉ bù được một phần";
            }
            return "Chưa có bản ghi tồn kho trong hệ thống, đề xuất đặt theo định mức an toàn";
        }

        if (quantityAvailable == minSafetyStock) {
            return "Tồn khả dụng vừa chạm ngưỡng an toàn, không cần đặt thêm";
        }

        if (quantityAvailable > minSafetyStock) {
            return "Tồn khả dụng cao hơn định mức an toàn, kho đủ hàng";
        }

        int deficit = Math.max(0, minSafetyStock - quantityAvailable);
        if (incomingQuantity >= deficit) {
            return "Tồn khả dụng dưới định mức an toàn nhưng đã có đơn hàng OEM đang về đủ bù đắp";
        }
        if (incomingQuantity > 0) {
            return "Tồn khả dụng dưới định mức an toàn, hàng OEM đang về chỉ bù được một phần";
        }
        return "Tồn khả dụng dưới định mức an toàn, chưa có đơn hàng OEM đang về";
    }

    private void validatePagination(Pageable pageable) {
        if (pageable.getPageNumber() < 0) {
            throw new IllegalArgumentException("Chỉ số trang (page) không được nhỏ hơn 0");
        }
        if (pageable.getPageSize() <= 0) {
            throw new IllegalArgumentException("Kích thước trang (size) phải lớn hơn 0");
        }
        if (pageable.getPageSize() > MAX_PAGE_SIZE) {
            throw new IllegalArgumentException("Kích thước trang (size) tối đa cho phép là " + MAX_PAGE_SIZE);
        }
    }
}
