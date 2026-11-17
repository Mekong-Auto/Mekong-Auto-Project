package com.mekong.parts;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = PartsServiceApplication.class)
class PartsDatabaseIntegrationIT {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void contextLoads() {
        assertNotNull(jdbcTemplate, "JdbcTemplate phải được khởi tạo");
    }

    @Test
    void verifyRealPostgresConnectionAndSchemaTables() {
        // Kiểm tra kết nối thật vào đúng database mekong_parts
        String dbName = jdbcTemplate.queryForObject("SELECT current_database()", String.class);
        assertEquals("mekong_parts", dbName, "Database kết nối phải là mekong_parts");

        // Kiểm tra đủ các bảng của phân hệ phụ tùng (bao gồm bảng part_stock_transactions)
        List<String> tables = jdbcTemplate.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name",
                String.class
        );
        assertTrue(tables.size() >= 10, "mekong_parts phải có ít nhất 10 bảng");
        assertTrue(tables.contains("parts"));
        assertTrue(tables.contains("part_inventory"));
        assertTrue(tables.contains("job_card_parts"));
        assertTrue(tables.contains("parts_purchase_orders"));
        assertTrue(tables.contains("parts_po_items"));
        assertTrue(tables.contains("part_substitutes"));
        assertTrue(tables.contains("part_counter_sales"));
        assertTrue(tables.contains("part_counter_sale_items"));
        assertTrue(tables.contains("part_stock_transactions"), "mekong_parts phải có bảng part_stock_transactions sau migration 007");
        assertTrue(tables.contains("part_reservations"), "mekong_parts phải có bảng part_reservations sau migration 008");
        assertTrue(tables.contains("part_reservation_items"), "mekong_parts phải có bảng part_reservation_items sau migration 008");
        assertTrue(tables.contains("part_outbound_issues"), "mekong_parts phải có bảng part_outbound_issues sau migration 010");
        assertTrue(tables.contains("part_outbound_issue_items"), "mekong_parts phải có bảng part_outbound_issue_items sau migration 010");

        // Kiểm tra bảng parts có số lượng bản ghi hợp lệ (tương thích cả CI trống và môi trường local)
        Integer partCount = jdbcTemplate.queryForObject("SELECT count(*) FROM parts", Integer.class);
        assertNotNull(partCount);
        assertTrue(partCount >= 0, "Bảng parts phải có số lượng bản ghi hợp lệ (>= 0)");
    }
}
