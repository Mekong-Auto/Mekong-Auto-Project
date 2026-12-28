package com.mekong.sales.service;

import com.mekong.sales.config.LeadActivityProperties;
import com.mekong.sales.dto.request.CreateLeadActivityRequest;
import com.mekong.sales.dto.request.LeadActivityListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.LeadActivityResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.entity.Lead;
import com.mekong.sales.entity.LeadActivity;
import com.mekong.sales.entity.LeadStatus;
import com.mekong.sales.exception.LeadActivityException;
import com.mekong.sales.exception.LeadNotFoundException;
import com.mekong.sales.repository.LeadActivityRepository;
import com.mekong.sales.repository.LeadRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.Predicate;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@EnableConfigurationProperties(LeadActivityProperties.class)
public class LeadActivityService {
    private final LeadRepository leads;
    private final LeadActivityRepository activities;
    private final CurrentActorProvider actors;
    private final EntityManager entityManager;
    private final Clock clock;
    private final LeadActivityProperties properties;
    private final TransactionTemplate writes;
    private final ObjectProvider<LeadRescoringService> rescorer;

    public LeadActivityService(LeadRepository leads, LeadActivityRepository activities, CurrentActorProvider actors,
            EntityManager entityManager, Clock clock, LeadActivityProperties properties) {
        this(leads, activities, actors, entityManager, clock, properties, null, null);
    }

    @Autowired
    public LeadActivityService(LeadRepository leads, LeadActivityRepository activities, CurrentActorProvider actors,
            EntityManager entityManager, Clock clock, LeadActivityProperties properties,
            PlatformTransactionManager transactions, ObjectProvider<LeadRescoringService> rescorer) {
        this.leads = leads;
        this.activities = activities;
        this.actors = actors;
        this.entityManager = entityManager;
        this.clock = clock;
        this.properties = properties;
        if (transactions != null) {
            this.writes = new TransactionTemplate(transactions);
            this.writes.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
            this.writes.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        } else {
            this.writes = null;
        }
        this.rescorer = rescorer;
    }

    @Transactional(readOnly = true)
    public ApiResponse<List<LeadActivityResponse>> list(UUID leadId, LeadActivityListRequest request) {
        CurrentActor actor = actors.current();
        var lead = staffOnly(actor) ? leads.findByLeadIdAndAssignedSalesStaffId(leadId, actor.userId()) : leads.findById(leadId);
        if (lead.isEmpty()) throw new LeadNotFoundException();
        var page = activities.findAll((root, query, builder) -> {
            var filters = new ArrayList<Predicate>();
            filters.add(builder.equal(root.get("leadId"), leadId));
            if (request.getActivityType() != null) filters.add(builder.equal(root.get("activityType"), request.getActivityType()));
            if (request.getFrom() != null) filters.add(builder.greaterThanOrEqualTo(root.get("occurredAt"), request.getFrom()));
            if (request.getTo() != null) filters.add(builder.lessThan(root.get("occurredAt"), request.getTo()));
            return builder.and(filters.toArray(Predicate[]::new));
        }, request.pageable());
        return new ApiResponse<>(page.map(LeadActivityService::response).getContent(), null,
                new PaginationMeta(page.getNumber() + 1, page.getSize(), page.getTotalElements(), page.getTotalPages()));
    }

    @Transactional(propagation = Propagation.NEVER)
    public LeadActivityResponse create(UUID leadId, CreateLeadActivityRequest request) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Lead activity creation requires a non-transactional caller");
        }
        LeadActivityResponse created = writes != null
                ? writes.execute(tx -> createInTransaction(leadId, request))
                : createInTransaction(leadId, request);
        if (rescorer != null) {
            LeadRescoringService service = rescorer.getIfAvailable();
            if (service != null) {
                service.rescore(leadId);
            }
        }
        return created;
    }

    private LeadActivityResponse createInTransaction(UUID leadId, CreateLeadActivityRequest request) {
        CurrentActor actor = actors.current();
        Lead lead = (staffOnly(actor) ? leads.lockByIdAndOwner(leadId, actor.userId()) : leads.lockById(leadId))
                .orElseThrow(LeadNotFoundException::new);
        var occurredAt = request.getOccurredAt();
        if (occurredAt != null && occurredAt.toInstant().isAfter(clock.instant().plus(properties.maxFutureSkew()))) {
            throw new LeadActivityException("ACTIVITY_IN_FUTURE", "Activity time exceeds the allowed future skew");
        }
        var saved = activities.saveAndFlush(new LeadActivity(leadId, request.getActivityType(), request.getSummary(),
                request.getDetails(), request.getOutcome(), occurredAt, request.getNextActionAt(), actor.userId()));
        entityManager.refresh(saved);
        if (saved.getNextActionAt() != null && !saved.getNextActionAt().isAfter(saved.getOccurredAt())) {
            throw new LeadActivityException("NEXT_ACTION_NOT_AFTER_ACTIVITY", "Next action must follow the activity time");
        }
        if (lead.getStatus() != LeadStatus.WON && lead.getStatus() != LeadStatus.LOST && updateLead(lead, saved)) {
            leads.flush();
            entityManager.refresh(lead);
        }
        return response(saved);
    }

    private boolean updateLead(Lead lead, LeadActivity activity) {
        var occurredAt = activity.getOccurredAt();
        var next = activity.getNextActionAt();
        var contact = lead.getLastContactDate();
        var followUp = lead.getNextFollowUpDate();
        boolean updateContact = activity.getActivityType().isDirectContact()
                && (contact == null || occurredAt.isAfter(contact));
        boolean updateFollowUp = next != null && (followUp == null || !next.isEqual(followUp))
                && !occurredAt.isBefore(activities.latestOccurredAt(activity.getLeadId()));
        if (updateContact) lead.setLastContactDate(occurredAt);
        if (updateFollowUp) lead.setNextFollowUpDate(next);
        return updateContact || updateFollowUp;
    }

    private static boolean staffOnly(CurrentActor actor) {
        return !actor.roles().contains("SALES_MANAGER") && !actor.roles().contains("GENERAL_MANAGER");
    }

    private static LeadActivityResponse response(LeadActivity value) {
        return new LeadActivityResponse(value.getId(), value.getLeadId(), value.getActivityType(), value.getSummary(),
                value.getDetails(), value.getOutcome(), utc(value.getOccurredAt()), utc(value.getNextActionAt()),
                value.getCreatedBy(), utc(value.getCreatedAt()));
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }
}
