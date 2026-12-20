package com.mekong.workshop.controller;

import com.mekong.workshop.dto.RecallCampaignRequest;
import com.mekong.workshop.dto.RecallAffectedVehicleDTO;
import com.mekong.workshop.dto.RecallInviteRequest;
import com.mekong.workshop.dto.RecallCampaignSyncResponse;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.entity.RecallCampaignVin;
import com.mekong.workshop.service.RecallCampaignService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/v1/services/recalls/campaigns")
public class RecallCampaignController {
    private final RecallCampaignService service;
    public RecallCampaignController(RecallCampaignService service) { this.service = service; }
    @GetMapping public List<RecallCampaignEntity> list() { return service.list(); }
    @PostMapping public RecallCampaignEntity create(@RequestBody RecallCampaignRequest request) { return service.create(request); }
    @PostMapping("/sync-oem")
    @PreAuthorize("hasAnyRole('SERVICE_ADVISOR','WARRANTY_SPECIALIST','SERVICE_MANAGER','ADMIN',"
            + "'SYSTEM_ADMIN','GENERAL_MANAGER','MANAGER','GM')")
    public RecallCampaignSyncResponse syncOem() { return service.syncOemCampaign(); }
    @GetMapping("/{id}/affected-vehicles")
    public List<RecallAffectedVehicleDTO> affected(@PathVariable UUID id) { return service.affected(id); }
    @PostMapping("/{id}/invite")
    public List<RecallAffectedVehicleDTO> invite(
            @PathVariable UUID id, @RequestBody(required = false) RecallInviteRequest request) {
        return service.invite(id, request);
    }
}
