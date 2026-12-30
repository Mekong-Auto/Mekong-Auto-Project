package com.mekong.sales.service;

import com.mekong.sales.client.ContractDocumentStorage;
import com.mekong.sales.client.ContractDocumentStorage.DocumentNotFoundException;
import com.mekong.sales.client.ContractDocumentStorage.StorageUnavailableException;
import com.mekong.sales.client.ContractDocumentStorage.StoredContent;
import com.mekong.sales.dto.request.ContractDocumentDecisionRequest;
import com.mekong.sales.dto.request.ContractWorkflowReviewRequest;
import com.mekong.sales.dto.response.ContractReviewQueueItem;
import com.mekong.sales.dto.response.ContractSignedDocumentResponse;
import com.mekong.sales.dto.response.ContractWorkflowEventResponse;
import com.mekong.sales.dto.response.ContractWorkflowResponse;
import com.mekong.sales.entity.ContractSignedDocumentStatus;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.ContractWorkflowAction;
import com.mekong.sales.entity.ContractWorkflowStatus;
import com.mekong.sales.entity.QuotationApprovalStatus;
import com.mekong.sales.entity.SalesContract;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.QuotationRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

@Service
public class ContractWorkflowService {
    private static final Logger LOGGER = LoggerFactory.getLogger(ContractWorkflowService.class);

    private final ContractRepository contracts;
    private final QuotationRepository quotations;
    private final ContractPricingPolicy pricing;
    private final CurrentActorProvider actors;
    private final ContractSignedDocumentValidationPolicy validationPolicy;
    private final ObjectProvider<ContractDocumentStorage> storageProvider;
    private final ContractService contractService;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate uploadTransaction;

    public ContractWorkflowService(
            ContractRepository contracts,
            QuotationRepository quotations,
            ContractPricingPolicy pricing,
            CurrentActorProvider actors,
            ContractSignedDocumentValidationPolicy validationPolicy,
            ObjectProvider<ContractDocumentStorage> storageProvider,
            ContractService contractService,
            JdbcTemplate jdbc,
            PlatformTransactionManager transactions) {
        this.contracts = contracts;
        this.quotations = quotations;
        this.pricing = pricing;
        this.actors = actors;
        this.validationPolicy = validationPolicy;
        this.storageProvider = storageProvider;
        this.contractService = contractService;
        this.jdbc = jdbc;
        this.uploadTransaction = new TransactionTemplate(transactions);
        this.uploadTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Transactional(readOnly = true)
    public ContractWorkflowResponse get(UUID contractId) {
        SalesContract contract = findVisible(contractId, actors.current(), false);
        return workflow(contract);
    }

    @Transactional(readOnly = true)
    public List<ContractReviewQueueItem> reviewQueue() {
        requireManager(actors.current());
        List<QueueContract> rows = jdbc.query("""
                SELECT c.contract_id, c.contract_number, c.vin, c.customer_id, cu.full_name,
                       c.sales_staff_id, c.total_price, c.contract_status, c.workflow_status, c.created_at
                FROM public.sales_contracts c
                JOIN public.customers cu ON cu.customer_id = c.customer_id
                WHERE c.workflow_status IN ('PENDING_REVIEW', 'PENDING_SIGNATURE_VERIFICATION')
                  AND c.contract_status <> 'CANCELLED'
                ORDER BY c.created_at DESC, c.contract_id
                """, (rs, row) -> {
            return new QueueContract(
                    rs.getObject("contract_id", UUID.class),
                    rs.getString("contract_number"),
                    rs.getString("vin"),
                    rs.getObject("customer_id", UUID.class),
                    rs.getString("full_name"),
                    rs.getObject("sales_staff_id", UUID.class),
                    rs.getBigDecimal("total_price"),
                    ContractStatus.valueOf(rs.getString("contract_status")),
                    ContractWorkflowStatus.valueOf(rs.getString("workflow_status")),
                    rs.getObject("created_at", OffsetDateTime.class));
        });
        return rows.stream()
                .map(row -> new ContractReviewQueueItem(
                        row.contractId(),
                        row.contractNumber(),
                        row.vin(),
                        row.customerId(),
                        row.customerName(),
                        row.salesStaffId(),
                        row.totalPrice(),
                        row.paymentStatus(),
                        row.workflowStatus(),
                        row.createdAt(),
                        latestDocument(row.contractId())))
                .toList();
    }

    @Transactional
    public ContractWorkflowResponse submit(UUID contractId) {
        CurrentActor actor = actors.current();
        requireWriteRole(actor);
        SalesContract contract = findVisible(contractId, actor, true);
        requireNotCancelled(contract);
        if (contract.getSignedAt() != null) {
            throw new ContractException(422, "CONTRACT_NOT_SUBMITTABLE");
        }
        ContractWorkflowStatus current = contract.getWorkflowStatus();
        if (current != ContractWorkflowStatus.DRAFT && current != ContractWorkflowStatus.CHANGES_REQUESTED) {
            throw new ContractException(422, "CONTRACT_NOT_SUBMITTABLE");
        }
        // A resubmission still needs the manager who requested changes to review the corrections.
        if (current == ContractWorkflowStatus.DRAFT && matchesApprovedQuotation(contract)) {
            transition(contract, current, ContractWorkflowStatus.APPROVED,
                    ContractWorkflowAction.APPROVED, actor.userId(),
                    "Hệ thống chốt bản in tự động vì tổng tiền khớp với báo giá đã duyệt.");
        } else {
            transition(contract, current, ContractWorkflowStatus.PENDING_REVIEW,
                    ContractWorkflowAction.SUBMITTED_FOR_REVIEW, actor.userId(), null);
        }
        return workflow(contract);
    }

    private boolean matchesApprovedQuotation(SalesContract contract) {
        if (contract.getQuotationId() == null) return false;
        var quotation = quotations.findById(contract.getQuotationId()).orElse(null);
        if (quotation == null || quotation.getApprovalStatus() != QuotationApprovalStatus.APPROVED
                || !contract.getLeadId().equals(quotation.getLeadId())) {
            return false;
        }
        try {
            return pricing.fromQuotation(quotation).compareTo(contract.getTotalPrice()) == 0;
        } catch (ContractException exception) {
            if ("CONTRACT_AMOUNT_INCONSISTENT".equals(exception.getCode())) return false;
            throw exception;
        }
    }

    @Transactional
    public ContractWorkflowResponse review(UUID contractId, ContractWorkflowReviewRequest request) {
        CurrentActor actor = actors.current();
        requireManager(actor);
        SalesContract contract = findVisible(contractId, actor, true);
        requireNotCancelled(contract);
        if (contract.getWorkflowStatus() != ContractWorkflowStatus.PENDING_REVIEW) {
            throw new ContractException(422, "CONTRACT_NOT_AWAITING_REVIEW");
        }
        String note = normalizeNote(request.note());
        ContractWorkflowStatus next;
        ContractWorkflowAction action;
        if (request.decision() == ContractWorkflowReviewRequest.Decision.APPROVE) {
            next = ContractWorkflowStatus.APPROVED;
            action = ContractWorkflowAction.APPROVED;
        } else {
            requireNote(note);
            next = ContractWorkflowStatus.CHANGES_REQUESTED;
            action = ContractWorkflowAction.CHANGES_REQUESTED;
        }
        transition(contract, contract.getWorkflowStatus(), next, action, actor.userId(), note);
        return workflow(contract);
    }

    public ContractWorkflowResponse uploadSignedDocument(UUID contractId, MultipartFile file) {
        CurrentActor actor = actors.current();
        requireWriteRole(actor);
        SalesContract initial = findVisible(contractId, actor, false);
        requireNotCancelled(initial);
        if (initial.getWorkflowStatus() != ContractWorkflowStatus.APPROVED || initial.getSignedAt() != null) {
            throw new ContractException(422, "CONTRACT_NOT_APPROVED_FOR_SIGNED_DOCUMENT");
        }
        ContractSignedDocumentValidationPolicy.ValidatedDocument document = validationPolicy.validate(file);
        ContractDocumentStorage storage = requireStorage();
        UUID documentId = UUID.randomUUID();
        String storageKey = MinioContractDocumentStorageKey.key(contractId, documentId);
        store(storage, contractId, documentId, document);

        try {
            return uploadTransaction.execute(status -> recordUploadedDocument(
                    contractId, documentId, storageKey, document, actor.userId()));
        } catch (RuntimeException failure) {
            try {
                storage.delete(contractId, documentId);
            } catch (StorageUnavailableException cleanupFailure) {
                LOGGER.error("Failed to clean up an unreferenced contract document object after database failure", cleanupFailure);
            }
            throw failure;
        }
    }

    @Transactional
    public ContractWorkflowResponse requestDocumentResubmission(
            UUID contractId,
            ContractDocumentDecisionRequest request) {
        CurrentActor actor = actors.current();
        requireManager(actor);
        SalesContract contract = findVisible(contractId, actor, true);
        requireNotCancelled(contract);
        if (contract.getWorkflowStatus() != ContractWorkflowStatus.PENDING_SIGNATURE_VERIFICATION) {
            throw new ContractException(422, "CONTRACT_NOT_AWAITING_SIGNATURE_VERIFICATION");
        }
        String note = normalizeNote(request.note());
        requireNote(note);
        DocumentRecord document = latestDocumentRecord(contractId)
                .orElseThrow(() -> new ContractException(422, "CONTRACT_SIGNED_DOCUMENT_REQUIRED"));
        if (document.status() != ContractSignedDocumentStatus.PENDING) {
            throw new ContractException(422, "CONTRACT_SIGNED_DOCUMENT_REQUIRED");
        }
        jdbc.update("""
                UPDATE public.sales_contract_signed_documents
                SET document_status = 'REJECTED', verification_note = ?
                WHERE document_id = ? AND contract_id = ?
                """, note, document.id(), contractId);
        transition(contract, contract.getWorkflowStatus(), ContractWorkflowStatus.APPROVED,
                ContractWorkflowAction.DOCUMENT_RESUBMISSION_REQUESTED, actor.userId(), note);
        return workflow(contract);
    }

    @Transactional
    public ContractWorkflowResponse verifySignature(UUID contractId) {
        CurrentActor actor = actors.current();
        requireManager(actor);
        SalesContract contract = findVisible(contractId, actor, true);
        requireNotCancelled(contract);
        if (contract.getWorkflowStatus() != ContractWorkflowStatus.PENDING_SIGNATURE_VERIFICATION) {
            throw new ContractException(422, "CONTRACT_NOT_AWAITING_SIGNATURE_VERIFICATION");
        }
        DocumentRecord document = latestDocumentRecord(contractId)
                .orElseThrow(() -> new ContractException(422, "CONTRACT_SIGNED_DOCUMENT_REQUIRED"));
        if (document.status() != ContractSignedDocumentStatus.PENDING) {
            throw new ContractException(422, "CONTRACT_SIGNED_DOCUMENT_REQUIRED");
        }
        ContractDocumentStorage storage = requireStorage();
        try (StoredContent content = storage.openRead(contractId, document.id())) {
            // Confirm the pending signed document object is still readable on MinIO before signing/verifying.
        } catch (DocumentNotFoundException exception) {
            throw new ContractException(404, "CONTRACT_SIGNED_DOCUMENT_NOT_FOUND");
        } catch (StorageUnavailableException exception) {
            throw new ContractException(503, "CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE");
        }

        contractService.sign(contractId);
        jdbc.update("""
                UPDATE public.sales_contract_signed_documents
                SET document_status = 'VERIFIED', verified_by = ?, verified_at = CURRENT_TIMESTAMP
                WHERE document_id = ? AND contract_id = ? AND document_status = 'PENDING'
                """, actor.userId(), document.id(), contractId);
        transition(contract, contract.getWorkflowStatus(), ContractWorkflowStatus.VERIFIED,
                ContractWorkflowAction.SIGNATURE_VERIFIED, actor.userId(), null);
        return workflow(contract);
    }

    @Transactional(readOnly = true)
    public DownloadedDocument openDocument(UUID contractId, UUID documentId) {
        SalesContract contract = findVisible(contractId, actors.current(), false);
        DocumentRecord document = document(contractId, documentId)
                .orElseThrow(() -> new ContractException(404, "CONTRACT_SIGNED_DOCUMENT_NOT_FOUND"));
        ContractDocumentStorage storage = requireStorage();
        try {
            StoredContent content = storage.openRead(contractId, documentId);
            return new DownloadedDocument(contract.getContractNumber(), content);
        } catch (DocumentNotFoundException exception) {
            throw new ContractException(404, "CONTRACT_SIGNED_DOCUMENT_NOT_FOUND");
        } catch (StorageUnavailableException exception) {
            throw new ContractException(503, "CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE");
        }
    }

    private ContractWorkflowResponse recordUploadedDocument(
            UUID contractId,
            UUID documentId,
            String storageKey,
            ContractSignedDocumentValidationPolicy.ValidatedDocument document,
            UUID actorId) {
        CurrentActor actor = actors.current();
        SalesContract contract = findVisible(contractId, actor, true);
        requireNotCancelled(contract);
        if (contract.getWorkflowStatus() != ContractWorkflowStatus.APPROVED || contract.getSignedAt() != null) {
            throw new ContractException(422, "CONTRACT_NOT_APPROVED_FOR_SIGNED_DOCUMENT");
        }
        jdbc.update("""
                INSERT INTO public.sales_contract_signed_documents
                    (document_id, contract_id, storage_key, content_type, size_bytes, uploaded_by, document_status)
                VALUES (?, ?, ?, ?, ?, ?, 'PENDING')
                """, documentId, contractId, storageKey, document.contentType(),
                (long) document.bytes().length, actorId);
        transition(contract, contract.getWorkflowStatus(), ContractWorkflowStatus.PENDING_SIGNATURE_VERIFICATION,
                ContractWorkflowAction.SIGNED_DOCUMENT_UPLOADED, actorId, null);
        return workflow(contract);
    }

    private void transition(
            SalesContract contract,
            ContractWorkflowStatus previous,
            ContractWorkflowStatus next,
            ContractWorkflowAction action,
            UUID actorId,
            String note) {
        contract.setWorkflowStatus(next);
        contracts.saveAndFlush(contract);
        jdbc.update("""
                INSERT INTO public.sales_contract_workflow_events
                    (contract_id, action, previous_status, next_status, actor_id, note)
                VALUES (?, ?, ?, ?, ?, ?)
                """, contract.getId(), action.name(), previous.name(), next.name(), actorId, note);
    }

    private ContractWorkflowResponse workflow(SalesContract contract) {
        List<ContractWorkflowEventResponse> events = jdbc.query("""
                SELECT event_id, action, previous_status, next_status, actor_id, note, created_at
                FROM public.sales_contract_workflow_events
                WHERE contract_id = ?
                ORDER BY created_at, event_id
                """, (rs, row) -> new ContractWorkflowEventResponse(
                rs.getObject("event_id", UUID.class),
                ContractWorkflowAction.valueOf(rs.getString("action")),
                ContractWorkflowStatus.valueOf(rs.getString("previous_status")),
                ContractWorkflowStatus.valueOf(rs.getString("next_status")),
                rs.getObject("actor_id", UUID.class),
                rs.getString("note"),
                rs.getObject("created_at", OffsetDateTime.class)), contract.getId());
        return new ContractWorkflowResponse(contract.getId(), contract.getWorkflowStatus(), events, latestDocument(contract.getId()));
    }

    private ContractSignedDocumentResponse latestDocument(UUID contractId) {
        return latestDocumentRecord(contractId).map(DocumentRecord::response).orElse(null);
    }

    private java.util.Optional<DocumentRecord> latestDocumentRecord(UUID contractId) {
        List<DocumentRecord> rows = jdbc.query("""
                SELECT document_id, storage_key, content_type, size_bytes, document_status,
                       uploaded_at, verified_at, verification_note
                FROM public.sales_contract_signed_documents
                WHERE contract_id = ?
                ORDER BY uploaded_at DESC, document_id DESC
                LIMIT 1
                """, this::documentRecord, contractId);
        return rows.stream().findFirst();
    }

    private java.util.Optional<DocumentRecord> document(UUID contractId, UUID documentId) {
        try {
            return java.util.Optional.ofNullable(jdbc.queryForObject("""
                    SELECT document_id, storage_key, content_type, size_bytes, document_status,
                           uploaded_at, verified_at, verification_note
                    FROM public.sales_contract_signed_documents
                    WHERE contract_id = ? AND document_id = ?
                    """, this::documentRecord, contractId, documentId));
        } catch (EmptyResultDataAccessException exception) {
            return java.util.Optional.empty();
        }
    }

    private DocumentRecord documentRecord(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new DocumentRecord(
                rs.getObject("document_id", UUID.class),
                rs.getString("storage_key"),
                rs.getString("content_type"),
                rs.getLong("size_bytes"),
                ContractSignedDocumentStatus.valueOf(rs.getString("document_status")),
                rs.getObject("uploaded_at", OffsetDateTime.class),
                rs.getObject("verified_at", OffsetDateTime.class),
                rs.getString("verification_note"));
    }

    private SalesContract findVisible(UUID contractId, CurrentActor actor, boolean lock) {
        boolean staff = !actor.roles().contains("SALES_MANAGER")
                && !actor.roles().contains("GENERAL_MANAGER")
                && !actor.roles().contains("FINANCE_CASHIER");
        var result = staff
                ? (lock ? contracts.lockByIdAndOwner(contractId, actor.userId())
                        : contracts.findByIdAndSalesStaffId(contractId, actor.userId()))
                : (lock ? contracts.lockById(contractId) : contracts.findById(contractId));
        return result.orElseThrow(() -> new ContractException(404, "CONTRACT_NOT_FOUND"));
    }

    private ContractDocumentStorage requireStorage() {
        ContractDocumentStorage storage = storageProvider.getIfAvailable();
        if (storage == null) {
            throw new ContractException(503, "CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE");
        }
        return storage;
    }

    private static void store(
            ContractDocumentStorage storage,
            UUID contractId,
            UUID documentId,
            ContractSignedDocumentValidationPolicy.ValidatedDocument document) {
        try {
            storage.store(contractId, documentId, document.contentType(), document.bytes());
        } catch (StorageUnavailableException exception) {
            throw new ContractException(503, "CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE");
        }
    }

    private static void requireNotCancelled(SalesContract contract) {
        if (contract.getContractStatus() == ContractStatus.CANCELLED) {
            throw new ContractException(422, "CONTRACT_CANCELLED");
        }
    }

    private static void requireWriteRole(CurrentActor actor) {
        if (!actor.roles().contains("CAR_SALES_STAFF") && !actor.roles().contains("SALES_MANAGER")) {
            throw new org.springframework.security.access.AccessDeniedException("Contract workflow write access denied");
        }
    }

    private static void requireManager(CurrentActor actor) {
        if (!actor.roles().contains("SALES_MANAGER")) {
            throw new org.springframework.security.access.AccessDeniedException("Contract review requires SALES_MANAGER");
        }
    }

    private static String normalizeNote(String note) {
        return note == null || note.isBlank() ? null : note.trim();
    }

    private static void requireNote(String note) {
        if (note == null) throw new ContractException(400, "CONTRACT_WORKFLOW_NOTE_REQUIRED");
    }

    private record DocumentRecord(
            UUID id,
            String storageKey,
            String contentType,
            long sizeBytes,
            ContractSignedDocumentStatus status,
            OffsetDateTime uploadedAt,
            OffsetDateTime verifiedAt,
            String verificationNote) {
        ContractSignedDocumentResponse response() {
            return new ContractSignedDocumentResponse(id, contentType, sizeBytes, status, uploadedAt, verifiedAt, verificationNote);
        }
    }

    public record DownloadedDocument(String contractNumber, StoredContent content) {
    }

    private record QueueContract(
            UUID contractId,
            String contractNumber,
            String vin,
            UUID customerId,
            String customerName,
            UUID salesStaffId,
            java.math.BigDecimal totalPrice,
            ContractStatus paymentStatus,
            ContractWorkflowStatus workflowStatus,
            OffsetDateTime createdAt) {
    }

    private static final class MinioContractDocumentStorageKey {
        private static String key(UUID contractId, UUID documentId) {
            return com.mekong.sales.client.MinioContractDocumentStorage.objectKey(contractId, documentId);
        }
    }
}
