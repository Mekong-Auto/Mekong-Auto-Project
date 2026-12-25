package com.mekong.workshop.util;

import com.mekong.workshop.dto.WorkshopKpiReportDTO;
import com.mekong.workshop.dto.WorkshopVehicleHistoryPageDTO;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

/**
 * Helper tạo nội dung CSV chuẩn RFC 4180 kèm UTF-8 BOM để mở trực tiếp trên Microsoft Excel
 * không lỗi tiếng Việt và chống tấn công CSV Formula Injection.
 */
public final class WorkshopCsvExporter {

    public static final String UTF8_BOM = "\uFEFF";
    private static final String CRLF = "\r\n";
    private static final DateTimeFormatter DISPLAY_DATE_TIME =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final DateTimeFormatter ISO_OFFSET = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

    private WorkshopCsvExporter() {
    }

    /**
     * Chống CSV Injection và escape ô dữ liệu theo chuẩn RFC 4180.
     * Nếu giá trị bắt đầu bằng '=', '+', '-', '@', '\t', hoặc '\r' thì thêm tiền tố dấu nháy đơn (').
     */
    public static String escapeCell(Object raw) {
        if (raw == null) {
            return "";
        }
        String value = raw instanceof BigDecimal bd ? bd.toPlainString() : String.valueOf(raw);
        if (value.isEmpty()) {
            return "";
        }
        char first = value.charAt(0);
        if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
            value = "'" + value;
        }
        boolean needsQuotes = value.indexOf(',') >= 0
                || value.indexOf('"') >= 0
                || value.indexOf('\n') >= 0
                || value.indexOf('\r') >= 0;
        if (!needsQuotes) {
            return value;
        }
        return "\"" + value.replace("\"", "\"\"") + "\"";
    }

    public static String formatRow(Object... cells) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < cells.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(escapeCell(cells[i]));
        }
        return sb.toString();
    }

    public static byte[] buildVehicleHistoryCsv(List<WorkshopVehicleHistoryPageDTO.VehicleHistoryItem> items) {
        StringBuilder sb = new StringBuilder();
        sb.append(UTF8_BOM);
        sb.append(formatRow(
                "Mã phiếu",
                "Số khung (VIN)",
                "Biển số",
                "Dòng xe",
                "Khách hàng",
                "Loại dịch vụ",
                "Hình thức thanh toán",
                "Trạng thái",
                "Giờ tiếp nhận",
                "Giờ bắt đầu",
                "Giờ hẹn",
                "Giờ xong sửa",
                "Giờ QC",
                "Kết quả QC",
                "Giờ bàn giao",
                "Cycle Time (phút)",
                "Khoang",
                "Cố vấn dịch vụ",
                "Kỹ thuật viên",
                "Doanh thu KH (VND)",
                "Claim OEM (VND)")).append(CRLF);

        if (items != null) {
            for (WorkshopVehicleHistoryPageDTO.VehicleHistoryItem item : items) {
                String bayLabel = item.bayCode() != null ? item.bayCode() : "";
                String technicians = item.technicianNames() == null || item.technicianNames().isEmpty()
                        ? ""
                        : String.join("; ", item.technicianNames());
                sb.append(formatRow(
                        item.jobCardCode(),
                        item.vin(),
                        item.licensePlate(),
                        item.vehicleModel(),
                        item.customerName(),
                        item.serviceType(),
                        item.billingMode(),
                        item.status(),
                        formatDisplayDateTime(item.receivedAt()),
                        formatDisplayDateTime(item.startTime()),
                        formatDisplayDateTime(item.promisedAt()),
                        formatDisplayDateTime(item.endTime()),
                        formatDisplayDateTime(item.qcInspectedAt()),
                        item.qcResult(),
                        formatDisplayDateTime(item.handoverAt()),
                        item.cycleTimeMinutes(),
                        bayLabel,
                        item.serviceAdvisorName(),
                        technicians,
                        item.customerAmount(),
                        item.oemClaimAmount())).append(CRLF);
            }
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    public static byte[] buildKpiCsv(WorkshopKpiReportDTO kpi) {
        StringBuilder sb = new StringBuilder();
        sb.append(UTF8_BOM);

        // Khối 1: Bảng tổng hợp 4 cụm KPI
        sb.append(formatRow("BẢNG TỔNG HỢP KPI VẬN HÀNH XƯỞNG")).append(CRLF);
        sb.append(formatRow("Thời điểm tạo báo cáo (generatedAt)", formatIso(kpi.generatedAt()))).append(CRLF);
        sb.append(formatRow("Từ thời điểm (fromDate)", formatIso(kpi.fromDate()))).append(CRLF);
        sb.append(formatRow("Đến thời điểm (toDate)", formatIso(kpi.toDate()))).append(CRLF);
        sb.append(formatRow("Chế độ gom nhóm (groupByApplied)", kpi.groupByApplied())).append(CRLF);
        sb.append(CRLF);

        sb.append(formatRow("Nhóm chỉ số", "Chỉ số", "Giá trị", "Đơn vị")).append(CRLF);

        WorkshopKpiReportDTO.QcQualityMetrics qc = kpi.qcQuality();
        sb.append(formatRow("Chất lượng QC", "Tổng lượt QC", qc.totalQcInspections(), "lượt")).append(CRLF);
        sb.append(formatRow("Chất lượng QC", "Số lượt QC đạt (PASSED)", qc.passedQcInspections(), "lượt")).append(CRLF);
        sb.append(formatRow("Chất lượng QC", "Số lượt QC lỗi (FAILED)", qc.failedQcInspections(), "lượt")).append(CRLF);
        sb.append(formatRow("Chất lượng QC", "Số phiếu đã đánh giá QC", qc.evaluatedJobCards(), "phiếu")).append(CRLF);
        sb.append(formatRow("Chất lượng QC", "Số phiếu đạt ngay lần đầu (FTR)", qc.firstTimeRightJobCards(), "phiếu")).append(CRLF);
        sb.append(formatRow("Chất lượng QC", "Tỷ lệ First-Time-Right", qc.firstTimeRightRate(), "%")).append(CRLF);

        WorkshopKpiReportDTO.CapacityBottleneckMetrics cap = kpi.capacityAndBottlenecks();
        sb.append(formatRow("Công suất & tắc nghẽn", "Tổng số khoang", cap.totalBays(), "khoang")).append(CRLF);
        sb.append(formatRow("Công suất & tắc nghẽn", "Khoang đang hoạt động", cap.activeBays(), "khoang")).append(CRLF);
        sb.append(formatRow("Công suất & tắc nghẽn", "Khoang đang bận", cap.busyBays(), "khoang")).append(CRLF);
        sb.append(formatRow("Công suất & tắc nghẽn", "Khoang sẵn sàng", cap.availableBays(), "khoang")).append(CRLF);
        sb.append(formatRow("Công suất & tắc nghẽn", "Tỷ lệ sử dụng khoang", cap.bayUtilizationRate(), "%")).append(CRLF);
        sb.append(formatRow("Công suất & tắc nghẽn", "Job Card đang WAITING_PARTS", cap.waitingPartsJobCards(), "phiếu")).append(CRLF);
        sb.append(formatRow("Công suất & tắc nghẽn", "Đơn phụ kiện trước bàn giao WAITING_PARTS", cap.waitingPartsPreDeliveryRequests(), "đơn")).append(CRLF);

        WorkshopKpiReportDTO.CycleTimeMetrics ct = kpi.cycleTime();
        sb.append(formatRow("Hiệu suất thời gian", "Số phiếu hoàn tất tính Cycle Time", ct.completedJobCardsCount(), "phiếu")).append(CRLF);
        sb.append(formatRow("Hiệu suất thời gian", "Cycle Time trung bình", ct.avgCycleTimeHours(), "giờ")).append(CRLF);

        WorkshopKpiReportDTO.FinancialReconciliationMetrics fin = kpi.financialReconciliation();
        sb.append(formatRow("Đối chiếu tài chính", "Doanh thu quyết toán khách hàng (CUSTOMER)", fin.customerSettledRevenue(), "VND")).append(CRLF);
        sb.append(formatRow("Đối chiếu tài chính", "Tổng số Claim OEM (Bảo hành/Triệu hồi)", fin.totalOemClaimsCount(), "hồ sơ")).append(CRLF);
        sb.append(formatRow("Đối chiếu tài chính", "Tổng giá trị Claim OEM", fin.totalOemClaimsAmount(), "VND")).append(CRLF);

        Map<String, WorkshopKpiReportDTO.ClaimStatusSummary> byStatus = fin.oemClaimsByStatus();
        for (String status : List.of("SUBMITTED", "APPROVED", "PAID")) {
            WorkshopKpiReportDTO.ClaimStatusSummary summary = byStatus == null ? null : byStatus.get(status);
            long count = summary == null ? 0L : summary.count();
            BigDecimal amount = summary == null ? BigDecimal.ZERO : summary.totalAmount();
            sb.append(formatRow("Đối chiếu tài chính", "Claim OEM - " + status + " (số lượng)", count, "hồ sơ")).append(CRLF);
            sb.append(formatRow("Đối chiếu tài chính", "Claim OEM - " + status + " (giá trị)", amount, "VND")).append(CRLF);
        }

        // Khối 2: Bảng chi tiết chuỗi trend theo ngày/giờ
        sb.append(CRLF);
        sb.append(formatRow("CHI TIẾT CHUỖI XU HƯỚNG (TREND)")).append(CRLF);
        sb.append(formatRow(
                "Mốc thời gian (bucketLabel)",
                "Bắt đầu",
                "Kết thúc",
                "Số phiếu tiếp nhận",
                "Số phiếu hoàn tất",
                "QC đạt",
                "QC lỗi",
                "Doanh thu KH (VND)")).append(CRLF);

        if (kpi.trend() != null) {
            for (WorkshopKpiReportDTO.TrendBucket bucket : kpi.trend()) {
                sb.append(formatRow(
                        bucket.bucketLabel(),
                        formatDisplayDateTime(bucket.bucketStart()),
                        formatDisplayDateTime(bucket.bucketEnd()),
                        bucket.intakeJobCardsCount(),
                        bucket.completedJobCardsCount(),
                        bucket.qcPassedCount(),
                        bucket.qcFailedCount(),
                        bucket.customerSettledRevenue())).append(CRLF);
            }
        }

        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static String formatDisplayDateTime(OffsetDateTime value) {
        return value == null ? "" : value.atZoneSameInstant(WorkshopAnalyticsDateRange.VIETNAM_ZONE)
                .format(DISPLAY_DATE_TIME);
    }

    private static String formatIso(OffsetDateTime value) {
        return value == null ? "" : value.atZoneSameInstant(WorkshopAnalyticsDateRange.VIETNAM_ZONE)
                .format(ISO_OFFSET);
    }
}
