package com.mekong.workshop.service;

import com.mekong.workshop.dto.ServiceProgressEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

final class ServiceProgressEvents {

    static final String TOPIC = "/topic/service-progress";
    private static final Logger logger = LoggerFactory.getLogger(ServiceProgressEvents.class);

    private ServiceProgressEvents() {
    }

    static void publishAfterCommit(SimpMessagingTemplate messagingTemplate, ServiceProgressEvent event) {
        Runnable publish = () -> {
            try {
                messagingTemplate.convertAndSend(TOPIC, event);
            } catch (MessageDeliveryException exception) {
                logger.error("Failed to publish workshop progress event {} to {}",
                        event.eventType(), TOPIC, exception);
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()
                && TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    publish.run();
                }
            });
        } else {
            publish.run();
        }
    }
}
