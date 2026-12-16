package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record AppointmentReminderRequest(
        @NotNull Channel channel,
        @NotNull Result result,
        @Size(max = 1000) String note) {

    public enum Channel {
        PHONE,
        SMS,
        ZALO
    }

    public enum Result {
        CONFIRMED,
        NO_ANSWER,
        CALLBACK_LATER,
        WRONG_NUMBER
    }
}
