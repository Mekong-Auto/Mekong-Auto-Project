package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Size;

public class TestDriveFeedbackRequest {
    private boolean provided;
    private String feedbackNotes;
    @Size(max = 1000) public String getFeedbackNotes() { return feedbackNotes; }
    public void setFeedbackNotes(String value) {
        if (value != null && value.indexOf(0) >= 0) throw new IllegalArgumentException("Invalid feedback text");
        provided = true; feedbackNotes = value == null || value.isBlank() ? null : value.strip();
    }
    @AssertTrue(message = "feedbackNotes must be provided") @JsonIgnore
    public boolean isProvided() { return provided; }
    @JsonAnySetter public void rejectUnknown(String field, Object value) { throw new IllegalArgumentException("Unsupported feedback field"); }
}
