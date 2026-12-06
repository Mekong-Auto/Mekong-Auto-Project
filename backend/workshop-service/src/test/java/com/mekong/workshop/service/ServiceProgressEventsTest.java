package com.mekong.workshop.service;

import com.mekong.workshop.dto.ServiceProgressEvent;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

class ServiceProgressEventsTest {

    @AfterEach
    void clearTransactionSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
        TransactionSynchronizationManager.setActualTransactionActive(false);
    }

    @Test
    void publishesOnlyAfterAnActiveTransactionCommits() {
        SimpMessagingTemplate messagingTemplate = mock(SimpMessagingTemplate.class);
        ServiceProgressEvent event = new ServiceProgressEvent("TASK_STATUS_UPDATED", null, "tech-a",
                "2026-12-01T14:00:00+07:00", null);
        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);

        ServiceProgressEvents.publishAfterCommit(messagingTemplate, event);

        verifyNoInteractions(messagingTemplate);
        var synchronizations = TransactionSynchronizationManager.getSynchronizations();
        assertFalse(synchronizations.isEmpty());
        TransactionSynchronization synchronization = synchronizations.get(0);
        synchronization.afterCommit();
        verify(messagingTemplate).convertAndSend(ServiceProgressEvents.TOPIC, event);
    }
}
