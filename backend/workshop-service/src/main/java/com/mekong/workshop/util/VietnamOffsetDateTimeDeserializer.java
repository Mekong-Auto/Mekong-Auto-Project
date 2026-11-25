package com.mekong.workshop.util;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import java.io.IOException;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;

public class VietnamOffsetDateTimeDeserializer extends JsonDeserializer<OffsetDateTime> {

    private static final ZoneOffset VIETNAM_OFFSET = ZoneOffset.ofHours(7);

    @Override
    public OffsetDateTime deserialize(JsonParser parser, DeserializationContext context) throws IOException {
        String text = parser.getText();
        if (text == null || text.isBlank()) {
            return null;
        }
        String trimmed = text.trim();
        try {
            return OffsetDateTime.parse(trimmed).withOffsetSameInstant(VIETNAM_OFFSET);
        } catch (DateTimeParseException ignored) {
            return LocalDateTime.parse(trimmed).atOffset(VIETNAM_OFFSET);
        }
    }
}