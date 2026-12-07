package com.mekong.sales;

import com.fasterxml.jackson.databind.json.JsonMapper;
import com.mekong.sales.config.TestDriveProperties;
import com.mekong.sales.dto.request.*;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class TestDriveDtoTest {
    private final com.fasterxml.jackson.databind.ObjectMapper json=JsonMapper.builder().findAndAddModules().build();
    @Test void normalizationAndPatchPresenceAndOffset() throws Exception {
        var request=json.readValue("{\"vin\":\" mr2kuaag4n0040869 \",\"appointmentDate\":\"2030-01-01T09:00:00.123456+07:00\"}",PatchTestDriveRequest.class);
        assertThat(request.getVin()).isEqualTo("MR2KUAAG4N0040869");
        assertThat(request.getAppointmentDate().toString()).isEqualTo("2030-01-01T02:00:00.123456Z");
        assertThat(request.hasField("licenseImageUrl")).isFalse();
        assertThatThrownBy(()->json.readValue("{\"appointmentDate\":\"2030-01-01T09:00:00\"}",PatchTestDriveRequest.class))
                .isInstanceOf(com.fasterxml.jackson.databind.JsonMappingException.class);
        for(String field:new String[]{"vin","appointmentDate","licenseImageUrl"}) {
            assertThatThrownBy(()->json.readValue("{\""+field+"\":null}",PatchTestDriveRequest.class))
                    .isInstanceOf(com.fasterxml.jackson.databind.JsonMappingException.class);
        }
    }
    @Test void vinUrlFeedbackAndPropertiesValidation() {
        try(var factory=Validation.buildDefaultValidatorFactory()) {
            var validator=factory.getValidator();
            for(String vin:new String[]{"MR2KUAAG4N0040869","MHFBA3FS2R1055002"," mhfba3fs2r1055002 "}) {
                var request=new PatchTestDriveRequest();request.setVin(vin);assertThat(validator.validate(request)).isEmpty();
            }
            for(String vin:new String[]{"MR2KIAAG4N0040869","MR2KOAAG4N0040869","MR2KQAAG4N0040869","MHFIA3FS2R1055002","MHFOA3FS2R1055002","MHFQA3FS2R1055002","MHFBA3FS2R105500","MHFBA3FS2R10550021","TSTP5XXX000000001","short"}) {
                var request=new PatchTestDriveRequest();request.setVin(vin);assertThat(validator.validate(request)).isNotEmpty();
            }
            for(String url:new String[]{"", "file:///image", "https://", "https://user:password@example.com/image"}) {
                var request=new PatchTestDriveRequest();request.setLicenseImageUrl(url);assertThat(validator.validate(request)).isNotEmpty();
            }
            var feedback=new TestDriveFeedbackRequest();feedback.setFeedbackNotes("   ");assertThat(feedback.getFeedbackNotes()).isNull();
            feedback.setFeedbackNotes(" TEST-P5 ");assertThat(feedback.getFeedbackNotes()).isEqualTo("TEST-P5");
            feedback.setFeedbackNotes("x".repeat(1001));assertThat(validator.validate(feedback)).isNotEmpty();
            for(int slot:new int[]{15,60,240})assertThat(validator.validate(new TestDriveProperties(slot,5))).isEmpty();
            for(int slot:new int[]{14,241})assertThat(validator.validate(new TestDriveProperties(slot,5))).isNotEmpty();
            assertThat(validator.validate(new TestDriveProperties(60,0))).isNotEmpty();
        }
    }
}
