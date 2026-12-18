package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.JobCardResponse;
import com.mekong.workshop.dto.JobCardListResponse;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobCardChangeLog;
import com.mekong.workshop.entity.JobCardStatusHistory;
import com.mekong.workshop.entity.JobCardIntakePhoto;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.repository.JobCardIntakePhotoRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentMatchers;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class JobCardResponseMapperTest {

    private static final ZoneOffset VIETNAM_OFFSET = ZoneOffset.ofHours(7);

    private final JobTaskRepository taskRepository = mock(JobTaskRepository.class);
    private final CustomerVehicleRepository customerVehicleRepository = mock(CustomerVehicleRepository.class);
    private final ServiceBayRepository bayRepository = mock(ServiceBayRepository.class);
    private final WorkshopPersonnelRepository personnelRepository = mock(WorkshopPersonnelRepository.class);
    private final JobCardStatusHistoryRepository historyRepository =
            mock(JobCardStatusHistoryRepository.class);
    private final ServiceQuotationRepository quotationRepository = mock(ServiceQuotationRepository.class);
    private final JobCardIntakePhotoRepository intakePhotoRepository = mock(JobCardIntakePhotoRepository.class);
    private final MinioStorageService minioStorageService = mock(MinioStorageService.class);
    private final JobCardResponseMapper mapper = new JobCardResponseMapper(
            taskRepository, customerVehicleRepository, bayRepository, personnelRepository, historyRepository,
            quotationRepository, intakePhotoRepository, minioStorageService, new ObjectMapper());

    @Test
    void mapsPromisedTimeBayPersonnelNamesAndStatusHistory() {
        UUID jobCardId = UUID.randomUUID();
        UUID advisorId = UUID.randomUUID();
        UUID technicianId = UUID.randomUUID();
        LocalDateTime promisedAt = LocalDateTime.now().plusHours(3);
        JobCard jobCard = new JobCard();
        jobCard.setId(jobCardId);
        jobCard.setServiceAdvisorId(advisorId);
        jobCard.setPromisedAt(promisedAt);

        JobTask task = new JobTask();
        task.setId(UUID.randomUUID());
        task.setJobCardId(jobCardId);
        task.setBayId((short) 7);
        task.setTechnicianId(technicianId);
        task.setTaskName("Brake inspection");
        when(taskRepository.findByJobCardIdIn(List.of(jobCardId))).thenReturn(List.of(task));

        ServiceBay bay = mock(ServiceBay.class);
        when(bay.getId()).thenReturn((short) 7);
        when(bay.getBayNumber()).thenReturn("BAY-07");
        when(bayRepository.findAllById(ArgumentMatchers.<Iterable<Short>>any())).thenReturn(List.of(bay));
        when(personnelRepository.findAllById(ArgumentMatchers.<Iterable<UUID>>any())).thenReturn(List.of(
                new WorkshopPersonnel(advisorId, "Advisor Demo", "SERVICE_ADVISOR"),
                new WorkshopPersonnel(technicianId, "Technician Demo", "TECHNICIAN")));
        when(historyRepository.findByJobCardIdInOrderByChangedAtAscIdAsc(List.of(jobCardId))).thenReturn(List.of(
                new JobCardStatusHistory(1L, jobCardId, "INTAKE", promisedAt.minusHours(1), "advisor")));

        JobCardResponse response = mapper.toResponse(jobCard);

        assertEquals(promisedAt.atOffset(VIETNAM_OFFSET), response.promisedAt());
        assertEquals("BAY-07", response.bayNumber());
        assertEquals("Advisor Demo", response.advisorName());
        assertEquals(List.of("Technician Demo"), response.technicianNames());
        assertEquals("INTAKE", response.statusHistory().get(0).status());
        assertEquals(promisedAt.minusHours(1).atOffset(VIETNAM_OFFSET), response.statusHistory().get(0).changedAt());
        assertEquals("advisor", response.statusHistory().get(0).changedBy());
    }

    @Test
    void mapsInspectionSystemsForDetailAndListAndDefaultsMissingSelectionsToEmptyLists() {
        JobCard card = new JobCard();
        card.setId(UUID.randomUUID());
        card.setVin("RL4BZ3CDX00000001");
        card.setServiceAdvisorId(UUID.randomUUID());
        card.setInspectionSystemCodes("[\"ENGINE\",\"BRAKES\"]");

        JobCardResponse detail = mapper.toResponse(card);
        JobCardListResponse listed = mapper.toListResponses(
                new PageImpl<>(List.of(card), PageRequest.of(0, 10), 1)).getContent().get(0);

        assertEquals(List.of("ENGINE", "BRAKES"), detail.inspectionSystemCodes());
        assertEquals(List.of("ENGINE", "BRAKES"), listed.inspectionSystemCodes());

        card.setInspectionSystemCodes(null);
        assertEquals(List.of(), mapper.toResponse(card).inspectionSystemCodes());
        assertEquals(List.of(), mapper.toListResponses(
                new PageImpl<>(List.of(card), PageRequest.of(0, 10), 1))
                .getContent().get(0).inspectionSystemCodes());
    }

    @Test
    void prefersBayAssignedToAnActiveTask() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = new JobCard();
        jobCard.setId(jobCardId);

        JobTask completedTask = new JobTask();
        completedTask.setJobCardId(jobCardId);
        completedTask.setBayId((short) 6);
        completedTask.setTaskName("A completed task");
        completedTask.setStatus("FINISHED");

        JobTask activeTask = new JobTask();
        activeTask.setJobCardId(jobCardId);
        activeTask.setBayId((short) 7);
        activeTask.setTaskName("Z active task");
        activeTask.setStatus("IN_PROGRESS");
        when(taskRepository.findByJobCardIdIn(List.of(jobCardId))).thenReturn(List.of(completedTask, activeTask));

        ServiceBay bay = mock(ServiceBay.class);
        when(bay.getId()).thenReturn((short) 7);
        when(bay.getBayNumber()).thenReturn("BAY-07");
        when(bayRepository.findAllById(ArgumentMatchers.<Iterable<Short>>any())).thenReturn(List.of(bay));
        when(personnelRepository.findAllById(ArgumentMatchers.<Iterable<UUID>>any())).thenReturn(List.of());
        when(historyRepository.findByJobCardIdInOrderByChangedAtAscIdAsc(List.of(jobCardId))).thenReturn(List.of());

        assertEquals("BAY-07", mapper.toResponse(jobCard).bayNumber());
    }

    @Test
    void mapsVehicleLevelDispatchAndHandoffEvenWithoutDispatchedTasks() {
        UUID jobCardId = UUID.randomUUID();
        UUID leadId = UUID.randomUUID();
        UUID helperId = UUID.randomUUID();
        UUID handedOffBy = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setPrimaryBayId((short) 4);
        card.setLeadTechnicianId(leadId);
        card.setHelperTechnicianId(helperId);
        card.setHandedOffAt(LocalDateTime.now());
        card.setHandedOffBy(handedOffBy);
        when(taskRepository.findByJobCardIdIn(List.of(jobCardId))).thenReturn(List.of());
        ServiceBay bay = mock(ServiceBay.class);
        when(bay.getId()).thenReturn((short) 4);
        when(bay.getBayNumber()).thenReturn("BAY-04");
        when(bayRepository.findAllById(ArgumentMatchers.<Iterable<Short>>any())).thenReturn(List.of(bay));
        when(personnelRepository.findAllById(ArgumentMatchers.<Iterable<UUID>>any())).thenReturn(List.of());
        when(historyRepository.findByJobCardIdInOrderByChangedAtAscIdAsc(List.of(jobCardId))).thenReturn(List.of());

        JobCardResponse response = mapper.toResponse(card);

        assertEquals((short) 4, response.primaryBayId());
        assertEquals("BAY-04", response.bayNumber());
        assertEquals(leadId, response.leadTechnicianId());
        assertEquals(helperId, response.helperTechnicianId());
        assertEquals(handedOffBy, response.handedOffBy());
        assertEquals(card.getHandedOffAt().atOffset(VIETNAM_OFFSET), response.handedOffAt());
    }

    @Test
    void mapsIntakePhotoUrlUsingCurrentPublicOriginAndObjectKey() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = new JobCard();
        jobCard.setId(jobCardId);
        JobCardIntakePhoto photo = new JobCardIntakePhoto(
                jobCardId, "job-cards/" + jobCardId + "/intake/photo.png",
                "http://minio:9000/stale/photo.png", "image/png");
        when(taskRepository.findByJobCardIdIn(List.of(jobCardId))).thenReturn(List.of());
        when(personnelRepository.findAllById(ArgumentMatchers.<Iterable<UUID>>any())).thenReturn(List.of());
        when(historyRepository.findByJobCardIdInOrderByChangedAtAscIdAsc(List.of(jobCardId))).thenReturn(List.of());
        when(intakePhotoRepository.findByJobCardIdInOrderByCreatedAtAsc(List.of(jobCardId))).thenReturn(List.of(photo));
        when(minioStorageService.publicUrlForObject(photo.getObjectKey()))
                .thenReturn("http://192.168.1.15:9000/mekong-workshop/" + photo.getObjectKey());

        JobCardResponse response = mapper.toResponse(jobCard);

        assertEquals(List.of("http://192.168.1.15:9000/mekong-workshop/" + photo.getObjectKey()),
                response.intakePhotos());
    }

    @Test
    void loadsRelatedDataOnceForMultipleJobCards() {
        UUID firstId = UUID.randomUUID();
        UUID secondId = UUID.randomUUID();
        List<UUID> cardIds = List.of(firstId, secondId);
        when(taskRepository.findByJobCardIdIn(cardIds)).thenReturn(List.of());
        when(bayRepository.findAllById(ArgumentMatchers.<Iterable<Short>>any())).thenReturn(List.of());
        when(personnelRepository.findAllById(ArgumentMatchers.<Iterable<UUID>>any())).thenReturn(List.of());
        when(historyRepository.findByJobCardIdInOrderByChangedAtAscIdAsc(cardIds)).thenReturn(List.of());
        when(quotationRepository.findByJobCardIdIn(cardIds)).thenReturn(List.of());
        when(intakePhotoRepository.findByJobCardIdInOrderByCreatedAtAsc(cardIds)).thenReturn(List.of());

        JobCard first = new JobCard();
        first.setId(firstId);
        JobCard second = new JobCard();
        second.setId(secondId);
        List<JobCardResponse> responses = mapper.toResponses(List.of(first, second));

        assertEquals(2, responses.size());
        verify(taskRepository, times(1)).findByJobCardIdIn(cardIds);
        verify(historyRepository, times(1)).findByJobCardIdInOrderByChangedAtAscIdAsc(cardIds);
        verify(quotationRepository, times(1)).findByJobCardIdIn(cardIds);
        verify(intakePhotoRepository, times(1)).findByJobCardIdInOrderByCreatedAtAsc(cardIds);
    }

    @Test
    void mapsListResponsesWithBatchedSummaryDataAndWithoutDetailCollections() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setStatus("IN_PROGRESS");
        card.setVin("RL4BZ3CDX00000001");
        card.setCustomerId(customerId);
        card.setJobCardNumber("JC-001");
        when(taskRepository.findByJobCardIdIn(List.of(jobCardId))).thenReturn(List.of());
        when(bayRepository.findAllById(ArgumentMatchers.<Iterable<Short>>any())).thenReturn(List.of());
        when(personnelRepository.findAllById(ArgumentMatchers.<Iterable<UUID>>any())).thenReturn(List.of());
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(card.getVin());
        vehicle.setCustomerId(customerId);
        vehicle.setCustomerName("Nguyễn An");
        vehicle.setCustomerPhone("0901234567");
        vehicle.setBrand("Mekong");
        vehicle.setModel("M1");
        vehicle.setLicensePlate("51A-12345");
        when(customerVehicleRepository.findByVinIn(List.of(card.getVin()))).thenReturn(List.of(vehicle));

        var responses = mapper.toListResponses(
                new PageImpl<>(List.of(card), PageRequest.of(0, 50), 1));

        JobCardListResponse response = responses.getContent().get(0);
        assertEquals(jobCardId, response.id());
        assertEquals("JC-001", response.jobCardNumber());
        assertEquals("RL4BZ3CDX00000001", response.vin());
        assertEquals("Nguyễn An", response.customerName());
        assertEquals("0901234567", response.customerPhone());
        assertEquals("Mekong M1", response.vehicleModel());
        assertEquals("51A-12345", response.licensePlate());
        verify(taskRepository).findByJobCardIdIn(List.of(jobCardId));
        verify(customerVehicleRepository).findByVinIn(List.of(card.getVin()));
        verify(historyRepository, org.mockito.Mockito.never())
                .findByJobCardIdInOrderByChangedAtAscIdAsc(org.mockito.ArgumentMatchers.anyList());
        verify(quotationRepository, org.mockito.Mockito.never()).findByJobCardIdIn(
                org.mockito.ArgumentMatchers.anyList());
        verify(intakePhotoRepository, org.mockito.Mockito.never())
                .findByJobCardIdInOrderByCreatedAtAsc(org.mockito.ArgumentMatchers.anyList());
    }

    @Test
    void enrichesChangeLogsWithTaskAndActorDetails() {
        UUID jobCardId = UUID.randomUUID();
        UUID taskId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        JobTask task = new JobTask();
        task.setId(taskId);
        task.setTaskName("Thay má phanh");
        when(taskRepository.findAllById(List.of(taskId))).thenReturn(List.of(task));

        WorkshopPersonnel advisor = new WorkshopPersonnel(
                UUID.randomUUID(), "Cố vấn An", "SERVICE_ADVISOR", "advisor.login");
        when(personnelRepository.findByLoginUsernameIn(List.of("advisor.login"))).thenReturn(List.of(advisor));
        when(personnelRepository.findAllById(List.of(customerId))).thenReturn(List.of());
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setCustomerId(customerId);
        vehicle.setCustomerName("Khách hàng Bình");
        when(customerVehicleRepository.findByCustomerIdIn(List.of(customerId))).thenReturn(List.of(vehicle));

        JobCardChangeLog staffChange = new JobCardChangeLog();
        staffChange.setId(UUID.randomUUID());
        staffChange.setJobCardId(jobCardId);
        staffChange.setJobTaskId(taskId);
        staffChange.setChangedBy("advisor.login");
        staffChange.setActionType("TASK_UPDATED");
        JobCardChangeLog customerChange = new JobCardChangeLog();
        customerChange.setId(UUID.randomUUID());
        customerChange.setJobCardId(jobCardId);
        customerChange.setChangedBy(customerId.toString());
        customerChange.setActionType("TASK_APPROVAL_UPDATED");

        var responses = mapper.toChangeLogResponses(List.of(staffChange, customerChange));

        assertEquals("Thay má phanh", responses.get(0).taskName());
        assertEquals("Cố vấn An", responses.get(0).changedByName());
        assertEquals("SERVICE_ADVISOR", responses.get(0).changedByRole());
        assertEquals("Khách hàng Bình", responses.get(1).changedByName());
        assertEquals("CUSTOMER", responses.get(1).changedByRole());
    }
}