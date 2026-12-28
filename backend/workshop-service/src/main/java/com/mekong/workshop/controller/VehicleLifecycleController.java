package com.mekong.workshop.controller;

import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.dto.VehicleLifecycleDTO;
import com.mekong.workshop.service.VehicleLifecycleService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * API Hồ sơ vòng đời xe 360° theo số khung (VIN) — 100% READ-ONLY.
 *
 * <p>Tổng hợp toàn bộ 8 nhóm sự kiện lịch sử xe (bàn giao Sales, lắp phụ kiện trước bàn giao,
 * chuyển chủ sở hữu, lịch hẹn, lệnh sửa chữa kèm mốc giờ/khoang/nhân sự, chiến dịch triệu hồi,
 * hồ sơ claim bảo hành/triệu hồi và phụ tùng thu hồi) sắp xếp theo thời gian giảm dần.</p>
 */
@RestController
@RequestMapping("/api/v1/services/vehicles")
public class VehicleLifecycleController {

    private final VehicleLifecycleService vehicleLifecycleService;

    public VehicleLifecycleController(VehicleLifecycleService vehicleLifecycleService) {
        this.vehicleLifecycleService = vehicleLifecycleService;
    }

    /**
     * Tra cứu hồ sơ vòng đời VIN 360° kèm trạng thái bảo hành hiện hành và danh sách sự kiện chi tiết.
     *
     * @param vin            Số khung xe (17 ký tự, không phân biệt hoa thường).
     * @param fromDate       Lọc sự kiện từ mốc ngày/giờ (tùy chọn, ISO date {@code yyyy-MM-dd} hoặc ISO datetime).
     * @param toDate         Lọc sự kiện đến mốc ngày/giờ (tùy chọn, phải {@code >= fromDate}).
     * @param authentication Thông tin xác thực; nếu là {@code ROLE_CUSTOMER} bắt buộc khớp chủ sở hữu hiện tại của xe.
     * @return {@code 200 OK} trả {@link VehicleLifecycleDTO} có {@code generatedAt} (+07:00), {@code vehicle}, {@code events}.
     *         {@code 400 Bad Request} nếu sai định dạng ngày hoặc {@code fromDate > toDate};
     *         {@code 401 Unauthorized} nếu chưa đăng nhập;
     *         {@code 403 Forbidden} nếu sai role hoặc {@code CUSTOMER} xem VIN không thuộc quyền sở hữu hiện tại;
     *         {@code 404 Not Found} nếu VIN không tồn tại trong hệ thống xưởng.
     */
    @GetMapping("/{vin}/lifecycle")
    @PreAuthorize("hasAnyRole('CUSTOMER','SERVICE_ADVISOR','FOREMAN_QC','WARRANTY_SPECIALIST',"
            + "'SERVICE_MANAGER','GENERAL_MANAGER','ADMIN','SYSTEM_ADMIN','MANAGER','GM')")
    public VehicleLifecycleDTO getLifecycle(
            @PathVariable(name = "vin") String vin,
            @RequestParam(name = "fromDate", required = false) String fromDate,
            @RequestParam(name = "toDate", required = false) String toDate,
            Authentication authentication) {
        return vehicleLifecycleService.getLifecycle(
                vin, WorkshopCustomerIdentity.customerId(authentication), fromDate, toDate);
    }
}
