package com.mekong.sales.repository;

import com.mekong.sales.client.HandoverDocumentStorage;
import com.mekong.sales.dto.response.HandoverSignedDocumentResponse;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class HandoverSignedDocumentRepository {
    private final NamedParameterJdbcTemplate jdbc;

    public HandoverSignedDocumentRepository(JdbcTemplate jdbc) {
        this.jdbc = new NamedParameterJdbcTemplate(jdbc);
    }

    public HandoverSignedDocumentResponse insert(UUID handoverId, UUID documentId, String contentType, long size, UUID actorId) {
        return jdbc.queryForObject("""
                INSERT INTO public.vehicle_handover_signed_documents
                    (handover_id, document_id, storage_key, content_type, size_bytes, uploaded_by)
                VALUES (:handoverId, :documentId, :storageKey, :contentType, :size, :actorId)
                RETURNING document_id, content_type, size_bytes, uploaded_at
                """, Map.of("handoverId", handoverId, "documentId", documentId,
                        "storageKey", HandoverDocumentStorage.objectKey(handoverId, documentId),
                        "contentType", contentType, "size", size, "actorId", actorId),
                (row, index) -> read(row));
    }

    public HandoverSignedDocumentResponse latest(UUID handoverId) {
        return latestByHandover(List.of(handoverId)).get(handoverId);
    }

    public Map<UUID, HandoverSignedDocumentResponse> latestByHandover(List<UUID> handoverIds) {
        if (handoverIds.isEmpty()) return Map.of();
        return jdbc.query("""
                SELECT DISTINCT ON (handover_id) handover_id, document_id, content_type, size_bytes, uploaded_at
                FROM public.vehicle_handover_signed_documents
                WHERE handover_id IN (:handoverIds)
                ORDER BY handover_id, uploaded_at DESC, document_id DESC
                """, Map.of("handoverIds", handoverIds), rows -> {
                    var result = new HashMap<UUID, HandoverSignedDocumentResponse>();
                    while (rows.next()) result.put(rows.getObject("handover_id", UUID.class), read(rows));
                    return result;
                });
    }

    private static HandoverSignedDocumentResponse read(ResultSet row) throws SQLException {
        return new HandoverSignedDocumentResponse(row.getObject("document_id", UUID.class),
                row.getString("content_type"), row.getLong("size_bytes"), row.getObject("uploaded_at", OffsetDateTime.class));
    }
}
