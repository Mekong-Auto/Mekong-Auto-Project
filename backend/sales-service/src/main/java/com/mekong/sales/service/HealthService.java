package com.mekong.sales.service;

import com.mekong.sales.dto.response.HealthResponse;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.dao.DataAccessResourceFailureException;

@Service
public class HealthService {
    private final JdbcTemplate jdbc;

    public HealthService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public HealthResponse check() {
        if (!Integer.valueOf(1).equals(jdbc.queryForObject("SELECT 1", Integer.class))) {
            throw new DataAccessResourceFailureException("Database health check failed");
        }
        return new HealthResponse("sales-service", "UP", "UP");
    }
}
