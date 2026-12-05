package com.mekong.sales.client;

import com.mekong.sales.dto.response.LeadAssigneeResponse;
import java.util.List;
import java.util.UUID;

public interface SalesStaffDirectory {
    List<LeadAssigneeResponse> findActiveSalesStaff();
    boolean isActiveSalesStaff(UUID userId);
}
