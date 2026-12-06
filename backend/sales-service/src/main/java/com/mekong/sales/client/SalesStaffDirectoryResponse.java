package com.mekong.sales.client;

import com.mekong.sales.dto.response.LeadAssigneeResponse;
import java.util.List;

public record SalesStaffDirectoryResponse(List<LeadAssigneeResponse> data) {}
