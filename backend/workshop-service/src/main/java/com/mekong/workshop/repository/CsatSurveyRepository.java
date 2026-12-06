package com.mekong.workshop.repository;

import com.mekong.workshop.entity.CsatSurvey;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.*;

public interface CsatSurveyRepository extends JpaRepository<CsatSurvey, UUID> {
    Optional<CsatSurvey> findByJobCardId(UUID jobCardId);

    @Query("""
            select coalesce(avg(survey.rating), 0.0), count(survey)
            from CsatSurvey survey
            """)
    List<Object[]> aggregateRating();

    @Query("""
            select coalesce(avg(survey.rating), 0.0), count(survey)
            from CsatSurvey survey
            where survey.createdAt is not null and survey.createdAt >= :fromTime
            """)
    List<Object[]> aggregateRatingFrom(@Param("fromTime") OffsetDateTime fromTime);

    @Query("""
            select coalesce(avg(survey.rating), 0.0), count(survey)
            from CsatSurvey survey
            where survey.createdAt is not null and survey.createdAt < :toTime
            """)
    List<Object[]> aggregateRatingTo(@Param("toTime") OffsetDateTime toTime);

    @Query("""
            select coalesce(avg(survey.rating), 0.0), count(survey)
            from CsatSurvey survey
            where survey.createdAt is not null
              and survey.createdAt >= :fromTime
              and survey.createdAt < :toTime
            """)
    List<Object[]> aggregateRatingBetween(@Param("fromTime") OffsetDateTime fromTime,
                                          @Param("toTime") OffsetDateTime toTime);
}
