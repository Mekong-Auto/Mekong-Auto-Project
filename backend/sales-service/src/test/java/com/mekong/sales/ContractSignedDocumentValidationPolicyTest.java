package com.mekong.sales;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.mekong.sales.exception.ContractException;
import com.mekong.sales.service.ContractSignedDocumentValidationPolicy;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

class ContractSignedDocumentValidationPolicyTest {
    private final ContractSignedDocumentValidationPolicy policy = new ContractSignedDocumentValidationPolicy();

    @Test
    void acceptsPdfAndChecksDeclaredTypeAgainstContent() {
        byte[] pdf = "%PDF-1.7\nbody\n%%EOF".getBytes(StandardCharsets.US_ASCII);
        var validated = policy.validate(new MockMultipartFile("file", "signed.pdf", "application/pdf", pdf));

        assertThat(validated.contentType()).isEqualTo("application/pdf");
        assertThat(validated.bytes()).containsExactly(pdf);
        assertThatThrownBy(() -> policy.validate(
                new MockMultipartFile("file", "signed.png", "image/png", pdf)))
                .isInstanceOfSatisfying(ContractException.class, error ->
                        assertThat(error.getCode()).isEqualTo("CONTRACT_DOCUMENT_INVALID"));
    }

    @Test
    void rejectsUnsupportedFilesAndFilesLargerThanTenMegabytes() {
        assertThatThrownBy(() -> policy.validate(
                new MockMultipartFile("file", "contract.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                        new byte[] {1, 2, 3})))
                .isInstanceOfSatisfying(ContractException.class, error ->
                        assertThat(error.getCode()).isEqualTo("CONTRACT_DOCUMENT_UNSUPPORTED_TYPE"));

        byte[] oversized = new byte[(int) ContractSignedDocumentValidationPolicy.MAX_FILE_BYTES + 1];
        assertThatThrownBy(() -> policy.validate(
                new MockMultipartFile("file", "large.pdf", "application/pdf", oversized)))
                .isInstanceOfSatisfying(ContractException.class, error ->
                        assertThat(error.getCode()).isEqualTo("CONTRACT_DOCUMENT_TOO_LARGE"));
    }
}
