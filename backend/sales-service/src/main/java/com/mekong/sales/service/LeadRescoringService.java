package com.mekong.sales.service;

import com.mekong.sales.client.LeadScoringClient;
import com.mekong.sales.client.LeadScoringClient.LeadScoringInput;
import com.mekong.sales.client.LeadScoringResult;
import com.mekong.sales.entity.Lead;
import com.mekong.sales.entity.TestDriveStatus;
import com.mekong.sales.repository.LeadRepository;
import com.mekong.sales.repository.QuotationRepository;
import com.mekong.sales.repository.TestDriveRepository;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Rescores a committed Lead outside any database transaction.
 * Protects against stale/late AI responses and preserves the latest valid score if AI fails.
 */
@Service
public class LeadRescoringService {
    private static final Logger log = LoggerFactory.getLogger(LeadRescoringService.class);

    private final LeadRepository leads;
    private final TestDriveRepository testDrives;
    private final QuotationRepository quotations;
    private final LeadScoringClient scoring;
    private final Clock clock;
    private final TransactionTemplate reads;
    private final TransactionTemplate writes;

    public LeadRescoringService(
            LeadRepository leads,
            TestDriveRepository testDrives,
            QuotationRepository quotations,
            LeadScoringClient scoring,
            Clock clock,
            PlatformTransactionManager transactions) {
        this.leads = leads;
        this.testDrives = testDrives;
        this.quotations = quotations;
        this.scoring = scoring;
        this.clock = clock;
        this.reads = new TransactionTemplate(transactions);
        this.reads.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.reads.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        this.reads.setReadOnly(true);
        this.writes = new TransactionTemplate(transactions);
        this.writes.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.writes.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        this.writes.setReadOnly(false);
    }

    @Transactional(propagation = Propagation.NEVER)
    public boolean rescore(UUID leadId) {
        if (leadId == null) {
            return false;
        }
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Lead rescoring must run outside a database transaction");
        }

        Snapshot snapshot;
        try {
            snapshot = reads.execute(tx -> loadSnapshot(leadId));
        } catch (RuntimeException ex) {
            log.warn("Failed to load Lead snapshot for rescoring: leadId={}", leadId, ex);
            return false;
        }
        if (snapshot == null) {
            return false;
        }

        LeadScoringResult result;
        try {
            result = scoring.scoreLead(snapshot.input());
        } catch (RuntimeException ex) {
            log.warn("AI rescoring failed; preserving previous valid score: leadId={}", leadId, ex);
            return false;
        }
        if (result == null || result.status() != LeadScoringResult.Status.SCORED) {
            return false;
        }

        try {
            Boolean applied = writes.execute(tx -> applyIfFresh(leadId, snapshot, result));
            return Boolean.TRUE.equals(applied);
        } catch (RuntimeException ex) {
            log.warn("Failed to persist Lead rescore result; preserving previous valid score: leadId={}", leadId, ex);
            return false;
        }
    }

    private Snapshot loadSnapshot(UUID leadId) {
        Lead lead = leads.findById(leadId).orElse(null);
        if (lead == null) {
            return null;
        }
        OffsetDateTime now = OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC);
        OffsetDateTime lastContact = utc(lead.getLastContactDate());
        OffsetDateTime nextFollowUp = utc(lead.getNextFollowUpDate());
        OffsetDateTime createdAt = utc(lead.getCreatedAt());

        long daysSinceLastContact = lastContact == null ? 0L : Math.max(0L, ChronoUnit.DAYS.between(lastContact, now));
        long leadAgeDays = createdAt == null ? 0L : Math.max(0L, ChronoUnit.DAYS.between(createdAt, now));
        long daysToNextFollowUp = nextFollowUp == null ? 0L : Math.max(0L, ChronoUnit.DAYS.between(now, nextFollowUp));
        boolean hasTestDrive = testDrives.existsByLeadIdAndStatus(leadId, TestDriveStatus.COMPLETED);
        boolean hasQuotation = quotations.existsByLeadId(leadId);
        boolean isRecentContact = lastContact != null && !lastContact.isBefore(now.minusDays(7));
        boolean isFollowUpSoon = nextFollowUp != null && !nextFollowUp.isBefore(now) && !nextFollowUp.isAfter(now.plusDays(7));

        LeadScoringInput input = new LeadScoringInput(
                lead.getLeadId(),
                lead.getSource(),
                lead.getInterestedModelId(),
                lead.getBudgetMin(),
                lead.getBudgetMax(),
                lead.getStatus(),
                lead.getAiScore(),
                lead.getAiClassification(),
                daysSinceLastContact,
                leadAgeDays,
                daysToNextFollowUp,
                hasTestDrive,
                hasQuotation,
                isRecentContact,
                isFollowUpSoon);
        return new Snapshot(
                input,
                utc(lead.getLastContactDate()),
                utc(lead.getNextFollowUpDate()),
                utc(lead.getAiScoredAt()),
                hasTestDrive,
                hasQuotation);
    }

    private boolean applyIfFresh(UUID leadId, Snapshot snapshot, LeadScoringResult result) {
        OffsetDateTime newScoredAt = OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC);
        Lead locked = leads.lockById(leadId).orElse(null);
        if (locked == null) {
            return false;
        }
        if (!isScoringInputEquivalent(leadId, locked, snapshot)
                || !Objects.equals(utc(locked.getAiScoredAt()), snapshot.scoredAt())) {
            log.info("Discarding stale AI rescore response for leadId={}", leadId);
            return false;
        }
        OffsetDateTime existingScoredAt = utc(locked.getAiScoredAt());
        if (existingScoredAt != null && !newScoredAt.isAfter(existingScoredAt)) {
            log.info("Discarding out-of-order AI rescore response for leadId={}", leadId);
            return false;
        }
        if (!locked.applyRescoring(result, newScoredAt)) {
            return false;
        }
        leads.saveAndFlush(locked);
        return true;
    }

    private boolean isScoringInputEquivalent(UUID leadId, Lead locked, Snapshot snapshot) {
        LeadScoringInput input = snapshot.input();
        return locked.getSource() == input.source()
                && Objects.equals(locked.getInterestedModelId(), input.modelId())
                && sameAmount(locked.getBudgetMin(), input.budgetMin())
                && sameAmount(locked.getBudgetMax(), input.budgetMax())
                && locked.getStatus() == input.status()
                && Objects.equals(utc(locked.getLastContactDate()), snapshot.lastContactDate())
                && Objects.equals(utc(locked.getNextFollowUpDate()), snapshot.nextFollowUpDate())
                && testDrives.existsByLeadIdAndStatus(leadId, TestDriveStatus.COMPLETED) == snapshot.hasTestDrive()
                && quotations.existsByLeadId(leadId) == snapshot.hasQuotation();
    }

    private static boolean sameAmount(java.math.BigDecimal left, java.math.BigDecimal right) {
        if (left == null || right == null) {
            return left == right;
        }
        return left.compareTo(right) == 0;
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }

    private record Snapshot(
            LeadScoringInput input,
            OffsetDateTime lastContactDate,
            OffsetDateTime nextFollowUpDate,
            OffsetDateTime scoredAt,
            boolean hasTestDrive,
            boolean hasQuotation
    ) { }
}
