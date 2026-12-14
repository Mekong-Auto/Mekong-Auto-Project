package com.mekong.workshop.controller;

import com.mekong.workshop.dto.ReceptionAppointmentLookupDTO;
import com.mekong.workshop.dto.ReceptionCancelRequest;
import com.mekong.workshop.dto.ReceptionCheckInRequest;
import com.mekong.workshop.dto.ReceptionDiagnosisRequest;
import com.mekong.workshop.dto.ReceptionHistoryDTO;
import com.mekong.workshop.dto.ReceptionItemApprovalRequest;
import com.mekong.workshop.dto.ReceptionItemCreateRequest;
import com.mekong.workshop.dto.ReceptionListResponseDTO;
import com.mekong.workshop.dto.ReceptionPhotoDTO;
import com.mekong.workshop.dto.ReceptionPreliminaryDiagnosisRequest;
import com.mekong.workshop.dto.ReceptionReceiveRequest;
import com.mekong.workshop.dto.ReceptionResponseDTO;
import com.mekong.workshop.dto.ReceptionVehicleUpdateRequest;
import com.mekong.workshop.dto.ReceptionWalkInRequest;
import com.mekong.workshop.dto.InspectionSelectionRequest;
import com.mekong.workshop.entity.ReceptionIntakePhoto;
import com.mekong.workshop.service.ReceptionIntakePhotoService;
import com.mekong.workshop.service.ReceptionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services/receptions")
public class ReceptionController {
    private final ReceptionService receptionService;
    private final ReceptionIntakePhotoService photoService;

    public ReceptionController(ReceptionService receptionService, ReceptionIntakePhotoService photoService) {
        this.receptionService = receptionService;
        this.photoService = photoService;
    }

    @GetMapping({"/appointments/lookup", "/appointments"})
    public List<ReceptionAppointmentLookupDTO> lookupAppointments(
            @RequestParam(name = "appointmentCode", required = false) String appointmentCode,
            @RequestParam(name = "phone", required = false) String phone,
            @RequestParam(name = "licensePlate", required = false) String licensePlate,
            @RequestParam(name = "vin", required = false) String vin,
            Authentication authentication) {
        return receptionService.lookupAppointments(appointmentCode, phone, licensePlate, vin, authentication);
    }

    @GetMapping
    public ReceptionListResponseDTO list(
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "date", required = false) LocalDate date,
            @RequestParam(name = "vin", required = false) String vin,
            @RequestParam(name = "page", defaultValue = "1") int page,
            @RequestParam(name = "size", defaultValue = "20") int size,
            Authentication authentication) {
        return receptionService.list(status, date, vin, page, size, authentication);
    }

    @PostMapping("/check-in")
    @ResponseStatus(HttpStatus.CREATED)
    public ReceptionResponseDTO checkIn(@Valid @RequestBody ReceptionCheckInRequest request,
                                        Authentication authentication) {
        return receptionService.checkIn(request, authentication);
    }

    @PostMapping("/walk-ins")
    @ResponseStatus(HttpStatus.CREATED)
    public ReceptionResponseDTO createWalkIn(@Valid @RequestBody ReceptionWalkInRequest request,
                                             Authentication authentication) {
        return receptionService.createWalkIn(request, authentication);
    }

    @GetMapping("/mine")
    public List<ReceptionResponseDTO> getMine(Authentication authentication) {
        return receptionService.getMine(authentication);
    }

    @GetMapping("/{receptionId}")
    public ReceptionResponseDTO get(@PathVariable UUID receptionId, Authentication authentication) {
        return receptionService.get(receptionId, authentication);
    }

    @GetMapping("/{receptionId}/history")
    public List<ReceptionHistoryDTO> getHistory(@PathVariable UUID receptionId,
                                                Authentication authentication) {
        return receptionService.getHistory(receptionId, authentication);
    }

    @PostMapping("/{receptionId}/items")
    @ResponseStatus(HttpStatus.CREATED)
    public ReceptionResponseDTO addItem(@PathVariable UUID receptionId,
                                        @Valid @RequestBody ReceptionItemCreateRequest request,
                                        Authentication authentication) {
        return receptionService.addItem(receptionId, request, authentication);
    }

    @PatchMapping("/{receptionId}/items/{itemId}/diagnosis")
    public ReceptionResponseDTO updateDiagnosis(@PathVariable UUID receptionId,
                                                @PathVariable UUID itemId,
                                                @Valid @RequestBody ReceptionDiagnosisRequest request,
                                                Authentication authentication) {
        return receptionService.updateDiagnosis(receptionId, itemId, request, authentication);
    }

    @PatchMapping("/{receptionId}/preliminary-diagnosis")
    public ReceptionResponseDTO updatePreliminaryDiagnosis(
            @PathVariable(name = "receptionId") UUID receptionId,
            @Valid @RequestBody ReceptionPreliminaryDiagnosisRequest request,
            Authentication authentication) {
        return receptionService.updatePreliminaryDiagnosis(receptionId, request, authentication);
    }

    @PatchMapping("/{receptionId}/inspection-selection")
    public ReceptionResponseDTO updateInspectionSelection(
            @PathVariable(name = "receptionId") UUID receptionId,
            @Valid @RequestBody InspectionSelectionRequest request,
            Authentication authentication) {
        return receptionService.updateInspectionSelection(receptionId, request, authentication);
    }

    @PatchMapping("/{receptionId}/items/{itemId}/approval")
    public ReceptionResponseDTO approveItem(@PathVariable UUID receptionId,
                                            @PathVariable UUID itemId,
                                            @Valid @RequestBody ReceptionItemApprovalRequest request,
                                            Authentication authentication) {
        return receptionService.approveItem(receptionId, itemId, request, authentication);
    }

    @PostMapping("/{receptionId}/items/{itemId}/cancel")
    public ReceptionResponseDTO cancelItem(@PathVariable UUID receptionId,
                                           @PathVariable UUID itemId,
                                           @Valid @RequestBody ReceptionCancelRequest request,
                                           Authentication authentication) {
        return receptionService.cancelItem(receptionId, itemId, request, authentication);
    }

    @PatchMapping("/{receptionId}/vehicle")
    public ReceptionResponseDTO updateVehicle(@PathVariable UUID receptionId,
                                              @Valid @RequestBody ReceptionVehicleUpdateRequest request,
                                              Authentication authentication) {
        return receptionService.updateVehicle(receptionId, request, authentication);
    }

    @PostMapping("/{receptionId}/start-checking")
    public ReceptionResponseDTO startChecking(@PathVariable UUID receptionId,
                                              Authentication authentication) {
        return receptionService.startChecking(receptionId, authentication);
    }

    @PostMapping("/{receptionId}/waiting")
    public ReceptionResponseDTO returnToWaiting(@PathVariable UUID receptionId,
                                                Authentication authentication) {
        return receptionService.returnToWaiting(receptionId, authentication);
    }

    @PostMapping("/{receptionId}/received")
    public ReceptionResponseDTO receive(@PathVariable UUID receptionId,
                                        @Valid @RequestBody ReceptionReceiveRequest request,
                                        Authentication authentication) {
        return receptionService.receive(receptionId, request, authentication);
    }

    @PostMapping("/{receptionId}/cancel")
    public ReceptionResponseDTO cancel(@PathVariable UUID receptionId,
                                       @Valid @RequestBody ReceptionCancelRequest request,
                                       Authentication authentication) {
        return receptionService.cancel(receptionId, request, authentication);
    }

    @PostMapping("/{receptionId}/intake-images")
    @ResponseStatus(HttpStatus.CREATED)
    public List<ReceptionPhotoDTO> uploadImages(@PathVariable UUID receptionId,
                                                @RequestPart("files") List<MultipartFile> files,
                                                Authentication authentication) {
        receptionService.get(receptionId, authentication);
        return toPhotoDtos(photoService.upload(receptionId, files));
    }

    @GetMapping("/{receptionId}/intake-images")
    public List<ReceptionPhotoDTO> listImages(@PathVariable UUID receptionId,
                                              Authentication authentication) {
        return toPhotoDtos(photoService.list(receptionId, authentication));
    }

    private List<ReceptionPhotoDTO> toPhotoDtos(List<ReceptionIntakePhoto> photos) {
        return photos.stream()
                .map(photo -> new ReceptionPhotoDTO(
                        photo.getId(), photo.getPhotoUrl(), photo.getContentType(), photo.getCreatedAt()))
                .toList();
    }
}
