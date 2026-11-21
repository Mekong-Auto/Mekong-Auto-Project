package com.mekong.workshop.controller;

import com.mekong.workshop.dto.JobCardResponse;
import com.mekong.workshop.service.JobCardIntakePhotoService;
import com.mekong.workshop.service.JobCardResponseMapper;
import com.mekong.workshop.service.JobCardService;
import org.springframework.http.HttpStatus;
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
    public JobCardResponse upload(@PathVariable UUID id,
                                  @RequestPart("files") List<MultipartFile> files,
                                  Authentication authentication) {
        photoService.upload(id, files);
        return responseMapper.toResponse(jobCardService.get(id));
    }
}
