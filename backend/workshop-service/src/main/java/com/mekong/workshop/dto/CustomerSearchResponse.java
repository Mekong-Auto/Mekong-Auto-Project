package com.mekong.workshop.dto;

import java.util.List;

public record CustomerSearchResponse(List<CustomerDirectoryItemDTO> data, Meta meta) {
    public record Meta(long total, int page, int size) {
    }
}
