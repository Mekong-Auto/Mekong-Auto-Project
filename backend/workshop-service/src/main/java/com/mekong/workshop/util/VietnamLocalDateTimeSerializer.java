package com.mekong.workshop.util;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import java.io.IOException;
import java.time.LocalDateTime;
import java.time.ZoneId;

public class VietnamLocalDateTimeSerializer extends JsonSerializer<LocalDateTime> {
    @Override
    public void serialize(LocalDateTime value, JsonGenerator generator,
                           SerializerProvider serializers) throws IOException {
        generator.writeString(value.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toOffsetDateTime().toString());
    }
}
