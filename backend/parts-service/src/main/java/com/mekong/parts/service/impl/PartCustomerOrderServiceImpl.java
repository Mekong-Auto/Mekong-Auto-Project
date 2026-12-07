package com.mekong.parts.service.impl;

import com.mekong.parts.common.exception.PartCustomerOrderConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.dto.customerorder.CancelCustomerPartOrderRequestDTO;
import com.mekong.parts.dto.customerorder.CreateCustomerPartOrderRequestDTO;
import com.mekong.parts.dto.customerorder.CustomerPartOrderResponseDTO;
import com.mekong.parts.dto.customerorder.CustomerPartOrderStatus;
import com.mekong.parts.dto.customerorder.CustomerPartOrderType;
import com.mekong.parts.dto.customerorder.UpdateCustomerPartOrderRequestDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartCustomerOrder;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.repository.PartCustomerOrderRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.service.PartCustomerOrderService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class PartCustomerOrderServiceImpl implements PartCustomerOrderService {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Pattern VN_MOBILE_PHONE_PATTERN =
            Pattern.compile("^(03[2-9]|05[25689]|07[06-9]|08[1-9]|09[0-46-9])\\d{7}$");

    private final PartCustomerOrderRepository customerOrderRepository;
    private final PartRepository partRepository;
    private final PartInventoryRepository partInventoryRepository;

    public PartCustomerOrderServiceImpl(
            PartCustomerOrderRepository customerOrderRepository,
            PartRepository partRepository,
            PartInventoryRepository partInventoryRepository) {
        this.customerOrderRepository = customerOrderRepository;
        this.partRepository = partRepository;
        this.partInventoryRepository = partInventoryRepository;
    }

    @Override
    @Transactional
    public CustomerPartOrderResponseDTO createOrder(UUID customerId, CreateCustomerPartOrderRequestDTO request) {
        if (customerId == null) {
            throw new IllegalArgumentException("Không xác định được tài khoản khách hàng.");
        }

        Part part = partRepository.findById(request.getPartId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + request.getPartId()));

        if (part.getStatus() != PartCommercialStatus.ACTIVE) {
            throw new PartCustomerOrderConflictException("Phụ tùng này hiện đã ngừng kinh doanh, không thể đặt lịch.");
        }

        int quantity = request.getQuantity() != null ? request.getQuantity() : 1;
        validateStockAvailability(part, quantity);

        String normalizedPhone = normalizeAndValidatePhone(request.getContactPhone());
        validateAppointmentDate(request.getOrderType(), request.getAppointmentDate());

        LocalDateTime nowUtc = LocalDateTime.now(ZoneOffset.UTC);

        PartCustomerOrder order = new PartCustomerOrder();
        order.setOrderNumber(generateOrderNumber());
        order.setCustomerId(customerId);
        order.setPartId(part.getPartId());
        order.setPartNumber(part.getPartNumber());
        order.setPartName(part.getPartName());
        order.setUnitPrice(part.getRetailPrice());
        order.setQuantity(quantity);
        order.setOrderType(request.getOrderType());
        order.setContactName(request.getContactName().trim());
        order.setContactPhone(normalizedPhone);
        order.setVehicleInfo(request.getVehicleInfo().trim());
        order.setAppointmentDate(request.getOrderType() == CustomerPartOrderType.SERVICE
                ? request.getAppointmentDate()
                : null);
        order.setNotes(trimToNull(request.getNotes()));
        order.setStatus(CustomerPartOrderStatus.PENDING);
        order.setCreatedAt(nowUtc);
        order.setUpdatedAt(nowUtc);

        PartCustomerOrder saved = customerOrderRepository.save(order);
        return CustomerPartOrderResponseDTO.from(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CustomerPartOrderResponseDTO> listMyOrders(UUID customerId) {
        if (customerId == null) {
            throw new IllegalArgumentException("Không xác định được tài khoản khách hàng.");
        }
        return customerOrderRepository.findByCustomerIdOrderByCreatedAtDesc(customerId)
                .stream()
                .map(CustomerPartOrderResponseDTO::from)
                .toList();
    }

    @Override
    @Transactional
    public CustomerPartOrderResponseDTO updateOrder(
            UUID customerId, UUID orderId, UpdateCustomerPartOrderRequestDTO request) {
        PartCustomerOrder order = findOwnedOrder(customerId, orderId);

        if (order.getStatus() != CustomerPartOrderStatus.PENDING
                && order.getStatus() != CustomerPartOrderStatus.CONFIRMED) {
            throw new PartCustomerOrderConflictException(
                    "Chỉ có thể chỉnh sửa đơn/lịch hẹn đang ở trạng thái Chờ xác nhận hoặc Đã xác nhận.");
        }

        Part part = partRepository.findById(order.getPartId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phụ tùng của đơn hàng."));
        if (part.getStatus() != PartCommercialStatus.ACTIVE) {
            throw new PartCustomerOrderConflictException("Phụ tùng này hiện đã ngừng kinh doanh.");
        }

        int quantity = request.getQuantity() != null ? request.getQuantity() : 1;
        validateStockAvailability(part, quantity);

        String normalizedPhone = normalizeAndValidatePhone(request.getContactPhone());
        validateAppointmentDate(request.getOrderType(), request.getAppointmentDate());

        order.setQuantity(quantity);
        order.setOrderType(request.getOrderType());
        order.setContactName(request.getContactName().trim());
        order.setContactPhone(normalizedPhone);
        order.setVehicleInfo(request.getVehicleInfo().trim());
        order.setAppointmentDate(request.getOrderType() == CustomerPartOrderType.SERVICE
                ? request.getAppointmentDate()
                : null);
        order.setNotes(trimToNull(request.getNotes()));
        order.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));

        PartCustomerOrder saved = customerOrderRepository.save(order);
        return CustomerPartOrderResponseDTO.from(saved);
    }

    @Override
    @Transactional
    public CustomerPartOrderResponseDTO cancelOrder(
            UUID customerId, UUID orderId, CancelCustomerPartOrderRequestDTO request) {
        PartCustomerOrder order = findOwnedOrder(customerId, orderId);

        if (order.getStatus() == CustomerPartOrderStatus.CANCELLED) {
            throw new PartCustomerOrderConflictException("Lịch hẹn / đơn đặt phụ tùng này đã được huỷ trước đó.");
        }
        if (order.getStatus() == CustomerPartOrderStatus.COMPLETED) {
            throw new PartCustomerOrderConflictException("Không thể huỷ đơn đặt phụ tùng đã hoàn tất.");
        }

        order.setStatus(CustomerPartOrderStatus.CANCELLED);
        order.setCancelReason(request != null ? trimToNull(request.getCancelReason()) : null);
        order.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));

        PartCustomerOrder saved = customerOrderRepository.save(order);
        return CustomerPartOrderResponseDTO.from(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CustomerPartOrderResponseDTO> listAllOrders(
            CustomerPartOrderStatus status, CustomerPartOrderType orderType, String keyword) {
        String normalizedKeyword = keyword == null ? "" : keyword.trim().toLowerCase(Locale.ROOT);
        return customerOrderRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .filter(order -> status == null || order.getStatus() == status)
                .filter(order -> orderType == null || order.getOrderType() == orderType)
                .filter(order -> normalizedKeyword.isEmpty() || matchesKeyword(order, normalizedKeyword))
                .map(CustomerPartOrderResponseDTO::from)
                .toList();
    }

    @Override
    @Transactional
    public CustomerPartOrderResponseDTO confirmOrder(UUID orderId) {
        PartCustomerOrder order = customerOrderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy lịch hẹn / đơn đặt phụ tùng."));
        if (order.getStatus() != CustomerPartOrderStatus.PENDING) {
            throw new PartCustomerOrderConflictException(
                    "Chỉ có thể xác nhận đơn/lịch hẹn đang ở trạng thái Chờ xác nhận.");
        }
        order.setStatus(CustomerPartOrderStatus.CONFIRMED);
        order.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        return CustomerPartOrderResponseDTO.from(customerOrderRepository.save(order));
    }

    @Override
    @Transactional
    public CustomerPartOrderResponseDTO completeOrder(UUID orderId) {
        PartCustomerOrder order = customerOrderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy lịch hẹn / đơn đặt phụ tùng."));
        if (order.getStatus() != CustomerPartOrderStatus.PENDING
                && order.getStatus() != CustomerPartOrderStatus.CONFIRMED) {
            throw new PartCustomerOrderConflictException(
                    "Chỉ có thể hoàn tất đơn/lịch hẹn đang Chờ xác nhận hoặc Đã xác nhận.");
        }
        order.setStatus(CustomerPartOrderStatus.COMPLETED);
        order.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        return CustomerPartOrderResponseDTO.from(customerOrderRepository.save(order));
    }

    @Override
    @Transactional
    public CustomerPartOrderResponseDTO staffCancelOrder(UUID orderId, CancelCustomerPartOrderRequestDTO request) {
        PartCustomerOrder order = customerOrderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy lịch hẹn / đơn đặt phụ tùng."));
        if (order.getStatus() == CustomerPartOrderStatus.CANCELLED) {
            throw new PartCustomerOrderConflictException("Lịch hẹn / đơn đặt phụ tùng này đã được huỷ trước đó.");
        }
        if (order.getStatus() == CustomerPartOrderStatus.COMPLETED) {
            throw new PartCustomerOrderConflictException("Không thể huỷ đơn đặt phụ tùng đã hoàn tất.");
        }
        order.setStatus(CustomerPartOrderStatus.CANCELLED);
        order.setCancelReason(request != null ? trimToNull(request.getCancelReason()) : null);
        order.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        return CustomerPartOrderResponseDTO.from(customerOrderRepository.save(order));
    }

    private boolean matchesKeyword(PartCustomerOrder order, String keyword) {
        return containsIgnoreCase(order.getOrderNumber(), keyword)
                || containsIgnoreCase(order.getPartNumber(), keyword)
                || containsIgnoreCase(order.getPartName(), keyword)
                || containsIgnoreCase(order.getContactName(), keyword)
                || containsIgnoreCase(order.getContactPhone(), keyword)
                || containsIgnoreCase(order.getVehicleInfo(), keyword);
    }

    private boolean containsIgnoreCase(String value, String keyword) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(keyword);
    }

    private PartCustomerOrder findOwnedOrder(UUID customerId, UUID orderId) {
        if (customerId == null) {
            throw new IllegalArgumentException("Không xác định được tài khoản khách hàng.");
        }
        PartCustomerOrder order = customerOrderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy lịch hẹn / đơn đặt phụ tùng."));
        if (!order.getCustomerId().equals(customerId)) {
            throw new AccessDeniedException("Bạn không có quyền thao tác trên lịch hẹn phụ tùng của tài khoản khác.");
        }
        return order;
    }

    private void validateStockAvailability(Part part, int requestedQuantity) {
        int available = partInventoryRepository.findByPartId(part.getPartId())
                .map(PartInventory::getQuantityAvailable)
                .orElse(0);
        if (available <= 0) {
            throw new PartCustomerOrderConflictException(
                    "Phụ tùng " + part.getPartNumber() + " hiện đang tạm hết hàng tại kho.");
        }
        if (requestedQuantity > available) {
            throw new PartCustomerOrderConflictException(
                    "Số lượng đặt (" + requestedQuantity + ") vượt quá tồn kho khả dụng hiện tại (" + available + ").");
        }
    }

    private String normalizeAndValidatePhone(String rawPhone) {
        String normalized = rawPhone == null ? "" : rawPhone.replaceAll("[\\s.-]", "");
        if (!VN_MOBILE_PHONE_PATTERN.matcher(normalized).matches()) {
            throw new IllegalArgumentException(
                    "Số điện thoại không hợp lệ (bắt buộc đúng 10 chữ số di động Việt Nam).");
        }
        return normalized;
    }

    private void validateAppointmentDate(CustomerPartOrderType orderType, LocalDate appointmentDate) {
        LocalDate today = LocalDate.now(VN_ZONE);
        if (orderType == CustomerPartOrderType.SERVICE) {
            if (appointmentDate == null) {
                throw new IllegalArgumentException("Vui lòng chọn ngày hẹn lắp đặt mong muốn.");
            }
            if (appointmentDate.isBefore(today)) {
                throw new IllegalArgumentException("Ngày hẹn lắp đặt không được nhỏ hơn ngày hôm nay.");
            }
        } else if (appointmentDate != null && appointmentDate.isBefore(today)) {
            throw new IllegalArgumentException("Ngày hẹn không được nhỏ hơn ngày hôm nay.");
        }
    }

    private String generateOrderNumber() {
        String datePart = LocalDate.now(VN_ZONE).format(DateTimeFormatter.BASIC_ISO_DATE);
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase(Locale.ROOT);
        return "PTORD-" + datePart + "-" + suffix;
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
