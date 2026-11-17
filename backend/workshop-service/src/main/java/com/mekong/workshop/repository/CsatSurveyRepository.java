package com.mekong.workshop.repository;

import com.mekong.workshop.entity.CsatSurvey;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;

public interface CsatSurveyRepository extends JpaRepository<CsatSurvey, UUID> {
    Optional<CsatSurvey> findByJobCardId(UUID jobCardId);
}
