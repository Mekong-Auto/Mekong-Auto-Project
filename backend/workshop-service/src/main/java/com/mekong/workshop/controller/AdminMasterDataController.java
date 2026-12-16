package com.mekong.workshop.controller;

import com.mekong.workshop.dto.AdminMasterDataRequests;
import com.mekong.workshop.entity.*;
import com.mekong.workshop.service.AdminMasterDataService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services/admin")
@PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','WARRANTY_SPECIALIST')")
public class AdminMasterDataController {
    private final AdminMasterDataService service;

    public AdminMasterDataController(AdminMasterDataService service) {
        this.service = service;
    }

    @GetMapping("/service-bays")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public List<ServiceBay> getBays() {
        return service.listBays();
    }

    @PostMapping("/service-bays")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    @ResponseStatus(HttpStatus.CREATED)
    public ServiceBay createBay(@Valid @RequestBody AdminMasterDataRequests.ServiceBayRequest request) {
        return service.saveBay(null, request);
    }

    @PutMapping("/service-bays/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public ServiceBay updateBay(@PathVariable(name = "id") Short id,
                                @Valid @RequestBody AdminMasterDataRequests.ServiceBayRequest request) {
        return service.saveBay(id, request);
    }

    @PatchMapping("/service-bays/{id}/active")
    @PreAuthorize("hasAnyRole('FOREMAN_QC','SERVICE_MANAGER','ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public ServiceBay setBayActive(@PathVariable(name = "id") Short id,
                                   @RequestBody AdminMasterDataRequests.ActiveRequest request) {
        return service.setBayActive(id, request.active());
    }

    @GetMapping("/technicians")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public List<WorkshopPersonnel> getTechnicians() {
        return service.listPersonnel();
    }

    @PostMapping("/technicians")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    @ResponseStatus(HttpStatus.CREATED)
    public WorkshopPersonnel createTechnician(
            @Valid @RequestBody AdminMasterDataRequests.TechnicianRequest request) {
        return service.saveTechnician(null, request);
    }

    @PutMapping("/technicians/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public WorkshopPersonnel updateTechnician(
            @PathVariable(name = "id") UUID id,
            @Valid @RequestBody AdminMasterDataRequests.TechnicianRequest request) {
        return service.saveTechnician(id, request);
    }

    @PatchMapping("/technicians/{id}/active")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public WorkshopPersonnel setTechnicianActive(
            @PathVariable(name = "id") UUID id,
            @RequestBody AdminMasterDataRequests.ActiveRequest request) {
        return service.setPersonnelActive(id, request.active());
    }

    @GetMapping("/service-operations")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public List<ServiceOperation> getOperations() {
        return service.listOperations();
    }

    @PostMapping("/service-operations")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    @ResponseStatus(HttpStatus.CREATED)
    public ServiceOperation createOperation(
            @Valid @RequestBody AdminMasterDataRequests.ServiceOperationRequest request) {
        return service.saveOperation(null, request);
    }

    @PutMapping("/service-operations/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public ServiceOperation updateOperation(
            @PathVariable(name = "id") UUID id,
            @Valid @RequestBody AdminMasterDataRequests.ServiceOperationRequest request) {
        return service.saveOperation(id, request);
    }

    @PatchMapping("/service-operations/{id}/active")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public ServiceOperation setOperationActive(
            @PathVariable(name = "id") UUID id,
            @RequestBody AdminMasterDataRequests.ActiveRequest request) {
        return service.setOperationActive(id, request.active());
    }

    @GetMapping("/maintenance-packages")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public List<MaintenancePackage> getMaintenancePackages() {
        return service.listMaintenancePackages();
    }

    @PostMapping("/maintenance-packages")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    @ResponseStatus(HttpStatus.CREATED)
    public MaintenancePackage createMaintenancePackage(
            @Valid @RequestBody AdminMasterDataRequests.MaintenancePackageRequest request) {
        return service.saveMaintenancePackage(null, request);
    }

    @PutMapping("/maintenance-packages/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public MaintenancePackage updateMaintenancePackage(
            @PathVariable(name = "id") UUID id,
            @Valid @RequestBody AdminMasterDataRequests.MaintenancePackageRequest request) {
        return service.saveMaintenancePackage(id, request);
    }

    @PatchMapping("/maintenance-packages/{id}/active")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public MaintenancePackage setMaintenancePackageActive(
            @PathVariable(name = "id") UUID id,
            @RequestBody AdminMasterDataRequests.ActiveRequest request) {
        return service.setMaintenancePackageActive(id, request.active());
    }

    @PutMapping("/maintenance-packages/{id}/operations")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public MaintenancePackage setPackageOperations(
            @PathVariable(name = "id") UUID id, @RequestBody List<UUID> operationIds) {
        return service.replacePackageOperations(id, operationIds);
    }

    @GetMapping("/maintenance-packages/{id}/model-prices")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public List<MaintenancePackageModelPrice> getModelPrices(@PathVariable(name = "id") UUID id) {
        return service.listMaintenanceModelPrices(id);
    }

    @PutMapping("/maintenance-packages/{id}/model-prices")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public MaintenancePackageModelPrice setModelPrice(
            @PathVariable(name = "id") UUID id,
            @Valid @RequestBody AdminMasterDataRequests.MaintenanceModelPriceRequest request) {
        return service.saveMaintenanceModelPrice(id, request);
    }

    @DeleteMapping("/maintenance-packages/{id}/model-prices/{modelCode}")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteModelPrice(@PathVariable(name = "id") UUID id,
                                @PathVariable(name = "modelCode") String modelCode) {
        service.deleteMaintenanceModelPrice(id, modelCode);
    }

    @GetMapping("/inspection-packages")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public List<InspectionPackage> getInspectionPackages() {
        return service.listInspectionPackages();
    }

    @PostMapping("/inspection-packages")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    @ResponseStatus(HttpStatus.CREATED)
    public InspectionPackage createInspectionPackage(
            @Valid @RequestBody AdminMasterDataRequests.InspectionPackageRequest request) {
        return service.saveInspectionPackage(null, request);
    }

    @PutMapping("/inspection-packages/{code}")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public InspectionPackage updateInspectionPackage(
            @PathVariable(name = "code") String code,
            @Valid @RequestBody AdminMasterDataRequests.InspectionPackageRequest request) {
        return service.saveInspectionPackage(code, request);
    }

    @PatchMapping("/inspection-packages/{code}/active")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public InspectionPackage setInspectionPackageActive(
            @PathVariable(name = "code") String code,
            @RequestBody AdminMasterDataRequests.ActiveRequest request) {
        return service.setInspectionPackageActive(code, request.active());
    }

    @PutMapping("/inspection-packages/{code}/discount-rule")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public InspectionPackage setInspectionDiscount(
            @PathVariable(name = "code") String code,
            @Valid @RequestBody AdminMasterDataRequests.InspectionDiscountRequest request) {
        return service.setInspectionDiscount(code, request);
    }

    @GetMapping("/inspection-groups")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public List<InspectionGroup> getInspectionGroups() {
        return service.listInspectionGroups();
    }

    @PostMapping("/inspection-groups")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    @ResponseStatus(HttpStatus.CREATED)
    public InspectionGroup createInspectionGroup(
            @Valid @RequestBody AdminMasterDataRequests.InspectionGroupRequest request) {
        return service.saveInspectionGroup(null, request);
    }

    @PutMapping("/inspection-groups/{code}")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public InspectionGroup updateInspectionGroup(
            @PathVariable(name = "code") String code,
            @Valid @RequestBody AdminMasterDataRequests.InspectionGroupRequest request) {
        return service.saveInspectionGroup(code, request);
    }

    @PatchMapping("/inspection-groups/{code}/active")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER')")
    public InspectionGroup setInspectionGroupActive(
            @PathVariable(name = "code") String code,
            @RequestBody AdminMasterDataRequests.ActiveRequest request) {
        return service.setInspectionGroupActive(code, request.active());
    }

    @GetMapping("/warranty-policies")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','WARRANTY_SPECIALIST')")
    public List<WarrantyPolicy> getWarrantyPolicies() {
        return service.listWarrantyPolicies();
    }

    @PostMapping("/warranty-policies")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','WARRANTY_SPECIALIST')")
    @ResponseStatus(HttpStatus.CREATED)
    public WarrantyPolicy createWarrantyPolicy(
            @Valid @RequestBody AdminMasterDataRequests.WarrantyPolicyRequest request) {
        return service.saveWarrantyPolicy(null, request);
    }

    @PutMapping("/warranty-policies/{code}")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','WARRANTY_SPECIALIST')")
    public WarrantyPolicy updateWarrantyPolicy(
            @PathVariable(name = "code") String code,
            @Valid @RequestBody AdminMasterDataRequests.WarrantyPolicyRequest request) {
        return service.saveWarrantyPolicy(code, request);
    }

    @PatchMapping("/warranty-policies/{code}/active")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','WARRANTY_SPECIALIST')")
    public WarrantyPolicy setWarrantyPolicyActive(
            @PathVariable(name = "code") String code,
            @RequestBody AdminMasterDataRequests.ActiveRequest request) {
        return service.setWarrantyPolicyActive(code, request.active());
    }

    @GetMapping("/recall-campaigns")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','WARRANTY_SPECIALIST')")
    public List<RecallCampaignEntity> getRecallCampaigns() {
        return service.listRecallCampaigns();
    }

    @PostMapping("/recall-campaigns")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','WARRANTY_SPECIALIST')")
    @ResponseStatus(HttpStatus.CREATED)
    public RecallCampaignEntity createRecallCampaign(
            @Valid @RequestBody AdminMasterDataRequests.RecallCampaignRequest request) {
        return service.saveRecallCampaign(null, request);
    }

    @PutMapping("/recall-campaigns/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','WARRANTY_SPECIALIST')")
    public RecallCampaignEntity updateRecallCampaign(
            @PathVariable(name = "id") UUID id,
            @Valid @RequestBody AdminMasterDataRequests.RecallCampaignRequest request) {
        return service.saveRecallCampaign(id, request);
    }

    @GetMapping("/recall-campaigns/{id}/vins")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','WARRANTY_SPECIALIST')")
    public List<RecallCampaignVin> getCampaignVins(@PathVariable(name = "id") UUID id) {
        return service.listRecallVins(id);
    }

    @PostMapping("/recall-campaigns/{id}/vins")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','WARRANTY_SPECIALIST')")
    @ResponseStatus(HttpStatus.CREATED)
    public RecallCampaignVin addCampaignVin(
            @PathVariable(name = "id") UUID id,
            @Valid @RequestBody AdminMasterDataRequests.RecallVinRequest request) {
        return service.addRecallVin(id, request);
    }

    @PutMapping("/recall-campaigns/{id}/vins/{vinId}")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','WARRANTY_SPECIALIST')")
    public RecallCampaignVin updateCampaignVin(
            @PathVariable(name = "id") UUID id,
            @PathVariable(name = "vinId") UUID vinId,
            @Valid @RequestBody AdminMasterDataRequests.RecallVinUpdateRequest request) {
        return service.updateRecallVin(id, vinId, request);
    }

    @DeleteMapping("/recall-campaigns/{id}/vins/{vinId}")
    @PreAuthorize("hasAnyRole('ADMIN','SYSTEM_ADMIN','GENERAL_MANAGER','WARRANTY_SPECIALIST')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeCampaignVin(
            @PathVariable(name = "id") UUID id, @PathVariable(name = "vinId") UUID vinId) {
        service.removeRecallVin(id, vinId);
    }
}
