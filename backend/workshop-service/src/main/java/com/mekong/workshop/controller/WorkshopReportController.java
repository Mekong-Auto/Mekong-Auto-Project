package com.mekong.workshop.controller;

import com.mekong.workshop.dto.WorkshopKpiReportDTO;
import com.mekong.workshop.dto.WorkshopSlaAlertsDTO;
import com.mekong.workshop.dto.WorkshopVehicleHistoryPageDTO;
import com.mekong.workshop.service.WorkshopReportService;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;

/**
 * Cụm API Báo cáo, Giám sát vận hành và Xuất dữ liệu CSV (100% READ-ONLY) của Xưởng Dịch vụ.
 *
 * <p><b>Phân quyền (RBAC):</b> Chỉ cho phép nhân sự vận hành/quản lý nội bộ xưởng
 * ({@code SERVICE_ADVISOR}, {@code FOREMAN_QC}, {@code WARRANTY_SPECIALIST}, {@code SERVICE_MANAGER},
 * {@code GENERAL_MANAGER}, {@code ADMIN}, {@code SYSTEM_ADMIN}, {@code MANAGER}, {@code GM}).
 * Chặn {@code CUSTOMER}, {@code CAR_SALES_STAFF}, {@code SALES_MANAGER}, {@code TECHNICIAN} (403)
 * và yêu cầu chưa xác thực (401).</p>
 */
@RestController
@RequestMapping("/api/v1/services/reports")
public class WorkshopReportController {

    private static final String REPORT_INTERNAL_ROLES =
            "hasAnyRole('SERVICE_ADVISOR','FOREMAN_QC','WARRANTY_SPECIALIST',"
                    + "'SERVICE_MANAGER','GENERAL_MANAGER','ADMIN','SYSTEM_ADMIN','MANAGER','GM')";
    private static final MediaType TEXT_CSV_UTF8 = new MediaType("text", "csv", StandardCharsets.UTF_8);

    private final WorkshopReportService workshopReportService;

    public WorkshopReportController(WorkshopReportService workshopReportService) {
        this.workshopReportService = workshopReportService;
    }

    /**
     * Báo cáo KPI vận hành xưởng theo kỳ kèm chuỗi biểu đồ xu hướng (trend) theo ngày hoặc giờ.
     *
     * @param fromDate Mốc bắt đầu (tùy chọn, ISO date {@code yyyy-MM-dd} hoặc ISO datetime; mặc định 30 ngày gần nhất).
     * @param toDate   Mốc kết thúc (tùy chọn, ISO date hoặc ISO datetime; phải {@code >= fromDate}).
     * @param groupBy  Chế độ gom nhóm chuỗi trend: {@code AUTO} (mặc định: {@code <= 48h} gom theo {@code HOUR}, ngược lại {@code DAY}),
     *                 {@code DAY}, hoặc {@code HOUR} (tối đa 7 ngày / 168 giờ).
     * @return {@code 200 OK} trả {@link WorkshopKpiReportDTO} gồm {@code generatedAt}, 4 cụm KPI và mảng {@code trend}.
     *         {@code 400 Bad Request} nếu sai định dạng ngày, {@code fromDate > toDate}, sai {@code groupBy},
     *         hoặc {@code groupBy=HOUR} vượt quá 7 ngày ({@code INVALID_DATE_RANGE_FOR_HOURLY_GROUP}).
     *         {@code 401 Unauthorized} nếu thiếu JWT; {@code 403 Forbidden} nếu sai role.
     */
    @GetMapping("/kpi")
    @PreAuthorize(REPORT_INTERNAL_ROLES)
    public WorkshopKpiReportDTO getKpiReport(
            @RequestParam(name = "fromDate", required = false) String fromDate,
            @RequestParam(name = "toDate", required = false) String toDate,
            @RequestParam(name = "groupBy", required = false, defaultValue = "AUTO") String groupBy) {
        return workshopReportService.getKpiReport(fromDate, toDate, groupBy);
    }

    /**
     * Xuất file CSV (UTF-8 BOM, tương thích trực tiếp Microsoft Excel) cho báo cáo KPI vận hành và chuỗi trend.
     *
     * @param fromDate Mốc bắt đầu (tùy chọn, mặc định 30 ngày gần nhất).
     * @param toDate   Mốc kết thúc (tùy chọn).
     * @param groupBy  {@code AUTO} | {@code DAY} | {@code HOUR} (tối đa 7 ngày với {@code HOUR}).
     * @return {@code 200 OK} file CSV ({@code text/csv; charset=UTF-8}, {@code Content-Disposition: attachment; filename="workshop-kpi-<from>_<to>.csv"}).
     *         {@code 400 Bad Request} nếu tham số ngày/groupBy không hợp lệ; {@code 401}/{@code 403} theo RBAC.
     */
    @GetMapping(value = "/kpi/export", produces = "text/csv; charset=UTF-8")
    @PreAuthorize(REPORT_INTERNAL_ROLES)
    public ResponseEntity<byte[]> exportKpiCsv(
            @RequestParam(name = "fromDate", required = false) String fromDate,
            @RequestParam(name = "toDate", required = false) String toDate,
            @RequestParam(name = "groupBy", required = false, defaultValue = "AUTO") String groupBy) {
        WorkshopReportService.CsvExportResult export =
                workshopReportService.exportKpiCsv(fromDate, toDate, groupBy);
        return csvResponse(export);
    }

    /**
     * Quét thời gian thực các cảnh báo điểm nghẽn và vi phạm SLA của xưởng (phục vụ polling chuông cảnh báo trên FE).
     *
     * @return {@code 200 OK} trả {@link WorkshopSlaAlertsDTO} gồm {@code generatedAt} (+07:00), {@code summary}
     *         và danh sách {@code alerts} sắp xếp mức độ {@code HIGH} trước {@code MEDIUM}.
     *         {@code 401 Unauthorized} nếu thiếu JWT; {@code 403 Forbidden} nếu sai role.
     */
    @GetMapping("/sla-alerts")
    @PreAuthorize(REPORT_INTERNAL_ROLES)
    public WorkshopSlaAlertsDTO getSlaAlerts() {
        return workshopReportService.getSlaAlerts();
    }

    /**
     * Nhật ký phân trang toàn bộ xe đã và đang thực hiện dịch vụ trong xưởng kèm đầy đủ mốc giờ, nguồn lực và số tiền.
     *
     * @param fromDate    Mốc bắt đầu lọc theo ngày tạo phiếu (tùy chọn, mặc định 7 ngày gần nhất).
     * @param toDate      Mốc kết thúc (tùy chọn).
     * @param vin         Tìm chính xác hoặc chứa theo số khung VIN (không phân biệt hoa thường).
     * @param status      Lọc theo trạng thái Job Card (tùy chọn).
     * @param serviceType Lọc theo loại dịch vụ (tùy chọn).
     * @param page        Trang 0-based (mặc định {@code 0}).
     * @param size        Kích thước trang (mặc định {@code 20}, tối đa {@code 100}).
     * @return {@code 200 OK} trả {@link WorkshopVehicleHistoryPageDTO}.
     *         {@code 400 Bad Request} nếu sai ngày hoặc sai phân trang ({@code INVALID_PAGINATION});
     *         {@code 401}/{@code 403} theo RBAC.
     */
    @GetMapping("/vehicle-history")
    @PreAuthorize(REPORT_INTERNAL_ROLES)
    public WorkshopVehicleHistoryPageDTO getVehicleHistory(
            @RequestParam(name = "fromDate", required = false) String fromDate,
            @RequestParam(name = "toDate", required = false) String toDate,
            @RequestParam(name = "vin", required = false) String vin,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "serviceType", required = false) String serviceType,
            @RequestParam(name = "page", required = false, defaultValue = "0") Integer page,
            @RequestParam(name = "size", required = false, defaultValue = "20") Integer size) {
        return workshopReportService.getVehicleHistory(fromDate, toDate, vin, status, serviceType, page, size);
    }

    /**
     * Xuất file CSV (UTF-8 BOM, tối đa 5.000 bản ghi) cho nhật ký toàn bộ xe đã và đang làm trong xưởng.
     *
     * @param fromDate    Mốc bắt đầu (tùy chọn, mặc định 7 ngày gần nhất).
     * @param toDate      Mốc kết thúc (tùy chọn).
     * @param vin         Lọc theo số khung VIN (tùy chọn).
     * @param status      Lọc theo trạng thái Job Card (tùy chọn).
     * @param serviceType Lọc theo loại dịch vụ (tùy chọn).
     * @return {@code 200 OK} file CSV ({@code text/csv; charset=UTF-8},
     *         {@code Content-Disposition: attachment; filename="workshop-vehicle-history-<from>_<to>.csv"}).
     *         {@code 400 Bad Request} nếu tham số ngày không hợp lệ; {@code 401}/{@code 403} theo RBAC.
     */
    @GetMapping(value = "/vehicle-history/export", produces = "text/csv; charset=UTF-8")
    @PreAuthorize(REPORT_INTERNAL_ROLES)
    public ResponseEntity<byte[]> exportVehicleHistoryCsv(
            @RequestParam(name = "fromDate", required = false) String fromDate,
            @RequestParam(name = "toDate", required = false) String toDate,
            @RequestParam(name = "vin", required = false) String vin,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "serviceType", required = false) String serviceType) {
        WorkshopReportService.CsvExportResult export = workshopReportService.exportVehicleHistoryCsv(
                fromDate, toDate, vin, status, serviceType);
        return csvResponse(export);
    }

    private ResponseEntity<byte[]> csvResponse(WorkshopReportService.CsvExportResult export) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(TEXT_CSV_UTF8);
        headers.setContentDisposition(ContentDisposition.attachment()
                .filename(export.filename())
                .build());
        return ResponseEntity.ok()
                .headers(headers)
                .body(export.content());
    }
}
