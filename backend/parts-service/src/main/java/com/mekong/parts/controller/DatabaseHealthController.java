package com.mekong.parts.controller;

import com.mekong.parts.common.response.ApiResponse;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/parts")
public class DatabaseHealthController {

    private final JdbcTemplate jdbcTemplate;

    public DatabaseHealthController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping("/health")
    public ApiResponse<Map<String, Object>> checkDatabaseHealth() {
        Map<String, Object> result = new HashMap<>();

        // Kiểm tra kết nối và tên database đang kết nối thực tế
        String currentDb = jdbcTemplate.queryForObject("SELECT current_database()", String.class);
        String pgVersion = jdbcTemplate.queryForObject("SELECT version()", String.class);

        // Đọc danh sách các bảng thực tế trong schema public
        List<String> tables = jdbcTemplate.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name",
                String.class
        );

        result.put("status", "UP");
        result.put("database", currentDb);
        result.put("version", pgVersion);
        result.put("tableCount", tables.size());
        result.put("tables", tables);

        return ApiResponse.ok("Kết nối PostgreSQL thật thành công", result);
    }
}
