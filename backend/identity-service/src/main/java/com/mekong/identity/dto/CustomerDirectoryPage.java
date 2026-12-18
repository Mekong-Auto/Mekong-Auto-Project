package com.mekong.identity.dto;

import java.util.List;

public record CustomerDirectoryPage(List<CustomerDirectoryItem> data, Meta meta) {
    public record Meta(long total, int page, int size) {
    }
}
