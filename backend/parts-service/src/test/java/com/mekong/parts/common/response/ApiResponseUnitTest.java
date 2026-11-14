package com.mekong.parts.common.response;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class ApiResponseUnitTest {

    @Test
    void testOkResponse() {
        ApiResponse<String> response = ApiResponse.ok("test-data");
        assertTrue(response.isSuccess());
        assertEquals("Thành công", response.getMessage());
        assertEquals("test-data", response.getData());
        assertNotNull(response.getTimestamp());
    }

    @Test
    void testErrorResponse() {
        ApiResponse<Void> response = ApiResponse.error("Lỗi xảy ra");
        assertFalse(response.isSuccess());
        assertEquals("Lỗi xảy ra", response.getMessage());
        assertNull(response.getData());
        assertNotNull(response.getTimestamp());
    }
}
