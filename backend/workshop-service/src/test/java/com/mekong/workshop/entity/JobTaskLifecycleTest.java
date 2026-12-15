package com.mekong.workshop.entity;

import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JobTaskLifecycleTest {

    @Test
    void initializesUpdatedAtBeforeInsertWhenMissing() {
        JobTask task = new JobTask();

        task.setUpdatedAtOnCreate();

        assertNotNull(task.getUpdatedAt());
    }

    @Test
    void refreshesUpdatedAtBeforeUpdate() {
        JobTask task = new JobTask();
        OffsetDateTime previous = OffsetDateTime.parse("2000-01-01T00:00:00Z");
        task.setUpdatedAt(previous);

        task.setUpdatedAtOnUpdate();

        assertTrue(task.getUpdatedAt().isAfter(previous));
    }
}
