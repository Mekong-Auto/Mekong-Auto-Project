package com.mekong.workshop.controller;

import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.dto.JobCardResponse;
import com.mekong.workshop.dto.IntakeImageDTO;
import com.mekong.workshop.service.JobCardIntakePhotoService;
import com.mekong.workshop.service.JobCardResponseMapper;
import com.mekong.workshop.service.JobCardService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/services/job-cards")
public class IntakePhotoController {

    private final JobCardIntakePhotoService photoService;
    private final JobCardService jobCardService;
    private final JobCardResponseMapper responseMapper;

    public IntakePhotoController(JobCardIntakePhotoService photoService,
                                 JobCardService jobCardService,
                                 JobCardResponseMapper responseMapper) {
        this.photoService = photoService;
        this.jobCardService = jobCardService;
        this.responseMapper = responseMapper;
    }

    @PostMapping("/{id}/intake-photos")
    public JobCardResponse upload(@PathVariable(name = "id") UUID id,
                                  @RequestPart("files") List<MultipartFile> files,
                                  Authentication authentication) {
        photoService.upload(id, files);
        return responseMapper.toResponse(jobCardService.get(id));
    }

    @PostMapping("/{id}/intake-images")
    public List<IntakeImageDTO> uploadImages(@PathVariable(name = "id") UUID id,
                                             @RequestPart("files") List<MultipartFile> files) {
        return toDtos(photoService.upload(id, files));
    }

    @org.springframework.web.bind.annotation.GetMapping("/{id}/intake-images")
    public List<IntakeImageDTO> listImages(@PathVariable(name = "id") UUID id,
                                           Authentication authentication) {
        UUID customerId = authentication == null ? null : WorkshopCustomerIdentity.customerId(authentication);
        return toDtos(photoService.list(id, customerId));
    }

    private List<IntakeImageDTO> toDtos(List<com.mekong.workshop.entity.JobCardIntakePhoto> photos) {
        return photos.stream()
                .map(photo -> new IntakeImageDTO(photo.getId(), photo.getPhotoUrl(), photo.getCreatedAt()))
                .toList();
    }
}
