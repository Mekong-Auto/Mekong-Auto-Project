package com.mekong.workshop.service;

import com.mekong.workshop.dto.ServiceBayAvailabilityDTO;
import com.mekong.workshop.dto.TechnicianAvailabilityDTO;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ResourceAvailabilityServiceTest {

    private final JobCardRepository jobCardRepository = mock(JobCardRepository.class);
    private final ServiceBayRepository serviceBayRepository = mock(ServiceBayRepository.class);
    private final WorkshopPersonnelRepository personnelRepository = mock(WorkshopPersonnelRepository.class);
    private final JobTaskRepository jobTaskRepository = mock(JobTaskRepository.class);
    private final ResourceAvailabilityService service =
            new ResourceAvailabilityService(
                    jobCardRepository, serviceBayRepository, personnelRepository, jobTaskRepository);

    @Test
    void returnsBayAvailabilityFromOccupyingTasks() {
        ServiceBay busy = bay((short) 1, "B-01", true);
        ServiceBay inactive = bay((short) 2, "B-02", false);
        JobTask task = new JobTask();
        task.setBayId((short) 1);
        task.setStatus("IN_PROGRESS");
        when(serviceBayRepository.findAll()).thenReturn(List.of(busy, inactive));
        when(jobTaskRepository.findByStatusIn(List.of("DISPATCHED", "IN_PROGRESS", "PAUSED")))
                .thenReturn(List.of(task));

        List<ServiceBayAvailabilityDTO> result = service.getServiceBays();

        assertEquals(List.of("BUSY", "INACTIVE"), result.stream().map(ServiceBayAvailabilityDTO::status).toList());
    }

    @Test
    void returnsOnlyTechniciansAndMarksBusyTechnician() {
        UUID busyId = UUID.randomUUID();
        WorkshopPersonnel busy = personnel(busyId, "KTV 1", "TECHNICIAN");
        WorkshopPersonnel advisor = personnel(UUID.randomUUID(), "Advisor", "SERVICE_ADVISOR");
        JobTask task = new JobTask();
        task.setTechnicianId(busyId);
        task.setStatus("PAUSED");
        when(personnelRepository.findAll()).thenReturn(List.of(busy, advisor));
        when(jobTaskRepository.findByStatusIn(List.of("DISPATCHED", "IN_PROGRESS", "PAUSED")))
                .thenReturn(List.of(task));

        List<TechnicianAvailabilityDTO> result = service.getTechnicians();

        assertEquals(1, result.size());
        assertEquals("BUSY", result.get(0).status());
        assertEquals(busyId, result.get(0).id());
    }

    @Test
    void ignoresOccupyingTasksFromTheJobCardBeingDispatched() {
        UUID jobCardId = UUID.randomUUID();
        UUID technicianId = UUID.randomUUID();
        ServiceBay bay = bay((short) 1, "B-01", true);
        WorkshopPersonnel technician = personnel(technicianId, "KTV 1", "TECHNICIAN");
        JobTask currentVehicleTask = new JobTask();
        currentVehicleTask.setJobCardId(jobCardId);
        currentVehicleTask.setBayId((short) 1);
        currentVehicleTask.setTechnicianId(technicianId);
        currentVehicleTask.setStatus("IN_PROGRESS");
        when(serviceBayRepository.findAll()).thenReturn(List.of(bay));
        when(personnelRepository.findAll()).thenReturn(List.of(technician));
        when(jobTaskRepository.findByStatusIn(List.of("DISPATCHED", "IN_PROGRESS", "PAUSED")))
                .thenReturn(List.of(currentVehicleTask));

        assertEquals("AVAILABLE", service.getServiceBays(jobCardId).get(0).status());
        assertEquals("AVAILABLE", service.getTechnicians(jobCardId).get(0).status());
    }

    @Test
    void keepsBayBusyButReleasesTechnicianAfterJobCardPassesQc() {
        UUID jobCardId = UUID.randomUUID();
        UUID technicianId = UUID.randomUUID();
        ServiceBay bay = bay((short) 6, "BAY-06", true);
        WorkshopPersonnel technician = personnel(technicianId, "KTV 6", "TECHNICIAN");
        JobCard qcPassedCard = new JobCard();
        qcPassedCard.setId(UUID.randomUUID());
        qcPassedCard.setStatus("QC_PASSED");
        qcPassedCard.setPrimaryBayId((short) 6);
        JobTask finishedTask = new JobTask();
        finishedTask.setJobCardId(qcPassedCard.getId());
        finishedTask.setBayId((short) 6);
        finishedTask.setTechnicianId(technicianId);
        finishedTask.setStatus("FINISHED");
        when(jobCardRepository.findByStatusIn(List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED")))
                .thenReturn(List.of(qcPassedCard));
        when(jobCardRepository.findByStatusIn(List.of("IN_PROGRESS"))).thenReturn(List.of());
        when(jobTaskRepository.findByJobCardIdIn(List.of(qcPassedCard.getId())))
                .thenReturn(List.of(finishedTask));
        when(jobTaskRepository.findByStatusIn(List.of("DISPATCHED", "IN_PROGRESS", "PAUSED")))
                .thenReturn(List.of());
        when(serviceBayRepository.findAll()).thenReturn(List.of(bay));
        when(personnelRepository.findAll()).thenReturn(List.of(technician));

        assertEquals("BUSY", service.getServiceBays(jobCardId).get(0).status());
        assertEquals("AVAILABLE", service.getTechnicians(jobCardId).get(0).status());
    }

    @Test
    void dispatchedJobCardsDoNotOccupyResourcesByTheirCardStatus() {
        UUID dispatchedId = UUID.randomUUID();
        JobCard dispatched = new JobCard();
        dispatched.setId(dispatchedId);
        dispatched.setStatus("DISPATCHED");
        dispatched.setPrimaryBayId((short) 6);
        dispatched.setLeadTechnicianId(UUID.randomUUID());
        when(jobCardRepository.findByStatusIn(List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED")))
                .thenReturn(List.of());
        when(jobCardRepository.findByStatusIn(List.of("IN_PROGRESS"))).thenReturn(List.of());
        when(jobTaskRepository.findByStatusIn(List.of("DISPATCHED", "IN_PROGRESS", "PAUSED")))
                .thenReturn(List.of());
        when(serviceBayRepository.findAll()).thenReturn(List.of(bay((short) 6, "BAY-06", true)));
        when(personnelRepository.findAll()).thenReturn(List.of());

        assertEquals("AVAILABLE", service.getServiceBays().get(0).status());
        verify(jobCardRepository).findByStatusIn(List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED"));
    }

    private ServiceBay bay(short id, String number, boolean active) {
        ServiceBay bay = new ServiceBay();
        setField(bay, "id", id);
        setField(bay, "bayNumber", number);
        setField(bay, "active", active);
        return bay;
    }

    private WorkshopPersonnel personnel(UUID id, String name, String role) {
        return new WorkshopPersonnel(id, name, role);
    }

    private void setField(ServiceBay bay, String field, Object value) {
        try {
            java.lang.reflect.Field declaredField = ServiceBay.class.getDeclaredField(field);
            declaredField.setAccessible(true);
            declaredField.set(bay, value);
        } catch (ReflectiveOperationException exception) {
            throw new AssertionError(exception);
        }
    }
}
