package com.mekong.workshop.controller;

import com.mekong.workshop.exception.GlobalExceptionHandler;
import com.mekong.workshop.service.ReceptionIntakePhotoService;
import com.mekong.workshop.service.ReceptionService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;

import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ReceptionControllerTest {

    private final ReceptionService receptionService = mock(ReceptionService.class);
    private final LocalValidatorFactoryBean validator = new LocalValidatorFactoryBean();
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        validator.afterPropertiesSet();
        ReceptionController controller =
                new ReceptionController(receptionService, mock(ReceptionIntakePhotoService.class));
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setValidator(validator)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @AfterEach
    void tearDown() {
        validator.close();
    }

    @Test
    void emptyInspectionSelectionPassesBeanValidationAndReachesService() throws Exception {
        UUID receptionId = UUID.randomUUID();

        mockMvc.perform(patch("/api/v1/services/receptions/{receptionId}/inspection-selection", receptionId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"inspectionPackageCode\":null,\"systemCodes\":[]}"))
                .andExpect(status().isOk());

        verify(receptionService).updateInspectionSelection(
                eq(receptionId), any(com.mekong.workshop.dto.InspectionSelectionRequest.class), isNull());
    }
}
