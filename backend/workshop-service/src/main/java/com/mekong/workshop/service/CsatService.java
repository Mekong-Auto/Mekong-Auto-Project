package com.mekong.workshop.service;

import com.mekong.workshop.dto.CsatRequest;
import com.mekong.workshop.entity.CsatSurvey;
import com.mekong.workshop.repository.CsatSurveyRepository;
import com.mekong.workshop.repository.JobCardRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import com.mekong.workshop.exception.BusinessException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;

@Service
public class CsatService {
    private final CsatSurveyRepository surveyRepository;
    private final JobCardRepository jobCardRepository;
    public CsatService(CsatSurveyRepository surveyRepository, JobCardRepository jobCardRepository) {
        this.surveyRepository = surveyRepository; this.jobCardRepository = jobCardRepository;
    }
    public CsatSurvey submit(UUID jobCardId, CsatRequest request, UUID customerId, String submittedBy) {
        var card = jobCardRepository.findById(jobCardId).orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found"));
        if (customerId != null && !customerId.equals(card.getCustomerId()))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found");
        if (!"COMPLETED".equals(card.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "CSAT is available only after service completion");
        if (surveyRepository.findByJobCardId(jobCardId).isPresent())
            throw new BusinessException(HttpStatus.CONFLICT, "CSAT_ALREADY_EXISTS",
                    "Bạn đã đánh giá lệnh sửa chữa này rồi.");
        if (request == null || request.rating() == null || request.rating() < 1 || request.rating() > 5)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rating must be between 1 and 5");
        CsatSurvey survey = new CsatSurvey();
        survey.setJobCardId(jobCardId); survey.setRating(request.rating()); survey.setComment(request.comment());
        survey.setSubmittedBy(submittedBy); survey.setCreatedAt(OffsetDateTime.now(ZoneOffset.ofHours(7)));
        return surveyRepository.save(survey);
    }
    public CsatSurvey get(UUID jobCardId, UUID customerId) {
        var card = jobCardRepository.findById(jobCardId).orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found"));
        if (customerId != null && !customerId.equals(card.getCustomerId()))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found");
        return surveyRepository.findByJobCardId(jobCardId).orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "CSAT not found"));
    }
    public List<CsatSurvey> all() { return surveyRepository.findAll(); }
}
