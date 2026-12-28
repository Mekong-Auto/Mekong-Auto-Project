package com.mekong.workshop.util;

import com.mekong.workshop.dto.WorkshopKpiReportDTO;
import com.mekong.workshop.dto.WorkshopVehicleHistoryPageDTO;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class WorkshopCsvExporterTest {

    @Test
    void escapeCellHandlesNullRfc4180AndAllCsvInjectionPrefixes() {
        assertThat(WorkshopCsvExporter.escapeCell(null)).isEmpty();
        assertThat(WorkshopCsvExporter.escapeCell("")).isEmpty();
        assertThat(WorkshopCsvExporter.escapeCell("Nguyễn Văn An")).isEqualTo("Nguyễn Văn An");
        assertThat(WorkshopCsvExporter.escapeCell(new BigDecimal("654500.00"))).isEqualTo("654500.00");

        // RFC 4180: commas, quotes, newlines must be wrapped in double quotes with doubled quotes
        assertThat(WorkshopCsvExporter.escapeCell("Thay dầu, \"lọc\"\nmới"))
                .isEqualTo("\"Thay dầu, \"\"lọc\"\"\nmới\"");

        // CSV Formula Injection defense: =, +, -, @, \t, \r
        assertThat(WorkshopCsvExporter.escapeCell("=CMD|' /C calc'!A0"))
                .isEqualTo("'=CMD|' /C calc'!A0");
        assertThat(WorkshopCsvExporter.escapeCell("=SUM(A1,B1)"))
                .isEqualTo("\"'=SUM(A1,B1)\"");
        assertThat(WorkshopCsvExporter.escapeCell("+1+1")).isEqualTo("'+1+1");
        assertThat(WorkshopCsvExporter.escapeCell("-2+3")).isEqualTo("'-2+3");
        assertThat(WorkshopCsvExporter.escapeCell("@SUM(1+1)")).isEqualTo("'@SUM(1+1)");
        assertThat(WorkshopCsvExporter.escapeCell("\t=1+1")).isEqualTo("'\t=1+1");
        assertThat(WorkshopCsvExporter.escapeCell("\r=1+1")).isEqualTo("\"'\r=1+1\"");
    }

    @Test
    void buildVehicleHistoryCsvIncludesUtf8BomAll21ColumnsAndProtectsInjection() {
        WorkshopVehicleHistoryPageDTO.VehicleHistoryItem item =
                new WorkshopVehicleHistoryPageDTO.VehicleHistoryItem(
                        UUID.randomUUID(),
                        "JC-20261219-D1E56B71",
                        "MR2KUAAG2N0056519",
                        "60A-565.19",
                        "Toyota Corolla Cross 1.8HEV",
                        "=HYPERLINK(\"http://evil.local\",\"Click\")",
                        "GENERAL_REPAIR",
                        "CUSTOMER_PAY",
                        "COMPLETED",
                        OffsetDateTime.parse("2026-12-19T08:05:00+07:00"),
                        OffsetDateTime.parse("2026-12-19T09:00:00+07:00"),
                        OffsetDateTime.parse("2026-12-19T14:00:00+07:00"),
                        OffsetDateTime.parse("2026-12-19T11:30:00+07:00"),
                        OffsetDateTime.parse("2026-12-19T11:20:00+07:00"),
                        "PASSED",
                        OffsetDateTime.parse("2026-12-19T11:45:00+07:00"),
                        150L,
                        "BAY-02",
                        "Khoang BAY-02",
                        "Cố vấn A",
                        List.of("Kỹ thuật viên B", "Kỹ thuật viên C"),
                        new BigDecimal("654500.00"),
                        new BigDecimal("0.00"));

        byte[] bytes = WorkshopCsvExporter.buildVehicleHistoryCsv(List.of(item));

        assertStartsWithUtf8Bom(bytes);
        String text = new String(bytes, StandardCharsets.UTF_8);
        assertThat(text).startsWith(WorkshopCsvExporter.UTF8_BOM);

        String[] lines = text.substring(1).split("\r\n");
        assertThat(lines).hasSize(2);

        String expectedHeader = "Mã phiếu,Số khung (VIN),Biển số,Dòng xe,Khách hàng,Loại dịch vụ,"
                + "Hình thức thanh toán,Trạng thái,Giờ tiếp nhận,Giờ bắt đầu,Giờ hẹn,Giờ xong sửa,"
                + "Giờ QC,Kết quả QC,Giờ bàn giao,Cycle Time (phút),Khoang,Cố vấn dịch vụ,"
                + "Kỹ thuật viên,Doanh thu KH (VND),Claim OEM (VND)";
        assertThat(lines[0]).isEqualTo(expectedHeader);
        assertThat(lines[0].split(",")).hasSize(21);

        assertThat(lines[1]).contains("JC-20261219-D1E56B71,MR2KUAAG2N0056519,60A-565.19,Toyota Corolla Cross 1.8HEV");
        assertThat(lines[1]).contains("\"'=HYPERLINK(\"\"http://evil.local\"\",\"\"Click\"\")\"");
        assertThat(lines[1]).contains("2026-12-19 08:05:00,2026-12-19 09:00:00,2026-12-19 14:00:00,2026-12-19 11:30:00");
        assertThat(lines[1]).contains("2026-12-19 11:20:00,PASSED,2026-12-19 11:45:00,150,BAY-02,Cố vấn A");
        assertThat(lines[1]).contains("Kỹ thuật viên B; Kỹ thuật viên C,654500.00,0.00");
    }

    @Test
    void buildKpiCsvIncludesUtf8BomFourClustersGeneratedAtAndTrendTable() {
        OffsetDateTime from = OffsetDateTime.parse("2026-12-10T00:00:00+07:00");
        OffsetDateTime to = OffsetDateTime.parse("2026-12-11T23:59:59+07:00");
        OffsetDateTime generatedAt = OffsetDateTime.parse("2026-12-21T12:00:00+07:00");

        WorkshopKpiReportDTO kpi = new WorkshopKpiReportDTO(
                from,
                to,
                generatedAt,
                new WorkshopKpiReportDTO.QcQualityMetrics(4, 3, 1, 3, 2, new BigDecimal("66.67")),
                new WorkshopKpiReportDTO.CapacityBottleneckMetrics(25, 20, 5, 15, new BigDecimal("25.00"), 2, 1),
                new WorkshopKpiReportDTO.CycleTimeMetrics(2, new BigDecimal("4.00")),
                new WorkshopKpiReportDTO.FinancialReconciliationMetrics(
                        new BigDecimal("18500000.00"),
                        3,
                        new BigDecimal("6600000.00"),
                        Map.of(
                                "SUBMITTED", new WorkshopKpiReportDTO.ClaimStatusSummary(1, new BigDecimal("1200000.00")),
                                "APPROVED", new WorkshopKpiReportDTO.ClaimStatusSummary(1, new BigDecimal("2400000.00")),
                                "PAID", new WorkshopKpiReportDTO.ClaimStatusSummary(1, new BigDecimal("3000000.00")))),
                "DAY",
                List.of(
                        new WorkshopKpiReportDTO.TrendBucket(
                                "2026-12-10",
                                OffsetDateTime.parse("2026-12-10T00:00:00+07:00"),
                                OffsetDateTime.parse("2026-12-11T00:00:00+07:00"),
                                2, 1, 2, 0, new BigDecimal("654500.00")),
                        new WorkshopKpiReportDTO.TrendBucket(
                                "2026-12-11",
                                OffsetDateTime.parse("2026-12-11T00:00:00+07:00"),
                                OffsetDateTime.parse("2026-12-12T00:00:00+07:00"),
                                3, 1, 1, 1, new BigDecimal("17845500.00"))));

        byte[] bytes = WorkshopCsvExporter.buildKpiCsv(kpi);

        assertStartsWithUtf8Bom(bytes);
        String text = new String(bytes, StandardCharsets.UTF_8);
        assertThat(text)
                .contains("BẢNG TỔNG HỢP KPI VẬN HÀNH XƯỞNG")
                .contains("Thời điểm tạo báo cáo (generatedAt),2026-12-21T12:00:00+07:00")
                .contains("Chế độ gom nhóm (groupByApplied),DAY")
                .contains("Chất lượng QC,Tỷ lệ First-Time-Right,66.67,%")
                .contains("Công suất & tắc nghẽn,Tỷ lệ sử dụng khoang,25.00,%")
                .contains("Công suất & tắc nghẽn,Job Card đang WAITING_PARTS,2,phiếu")
                .contains("Công suất & tắc nghẽn,Đơn phụ kiện trước bàn giao WAITING_PARTS,1,đơn")
                .contains("Hiệu suất thời gian,Cycle Time trung bình,4.00,giờ")
                .contains("Đối chiếu tài chính,Doanh thu quyết toán khách hàng (CUSTOMER),18500000.00,VND")
                .contains("Đối chiếu tài chính,Claim OEM - PAID (giá trị),3000000.00,VND")
                .contains("CHI TIẾT CHUỖI XU HƯỚNG (TREND)")
                .contains("Mốc thời gian (bucketLabel),Bắt đầu,Kết thúc,Số phiếu tiếp nhận,Số phiếu hoàn tất,QC đạt,QC lỗi,Doanh thu KH (VND)")
                .contains("2026-12-10,2026-12-10 00:00:00,2026-12-11 00:00:00,2,1,2,0,654500.00")
                .contains("2026-12-11,2026-12-11 00:00:00,2026-12-12 00:00:00,3,1,1,1,17845500.00");
    }

    private void assertStartsWithUtf8Bom(byte[] bytes) {
        assertThat(bytes.length).isGreaterThanOrEqualTo(3);
        assertThat(bytes[0]).isEqualTo((byte) 0xEF);
        assertThat(bytes[1]).isEqualTo((byte) 0xBB);
        assertThat(bytes[2]).isEqualTo((byte) 0xBF);
    }
}
