package com.mekong.parts.service;

import com.mekong.parts.dto.customerorder.CancelCustomerPartOrderRequestDTO;
import com.mekong.parts.dto.customerorder.CreateCustomerPartOrderRequestDTO;
import com.mekong.parts.dto.customerorder.CustomerPartOrderResponseDTO;
import com.mekong.parts.dto.customerorder.CustomerPartOrderStatus;
import com.mekong.parts.dto.customerorder.CustomerPartOrderType;
import com.mekong.parts.dto.customerorder.UpdateCustomerPartOrderRequestDTO;

import java.util.List;
import java.util.UUID;

public interface PartCustomerOrderService {

    CustomerPartOrderResponseDTO createOrder(UUID customerId, CreateCustomerPartOrderRequestDTO request);

    List<CustomerPartOrderResponseDTO> listMyOrders(UUID customerId);

    CustomerPartOrderResponseDTO updateOrder(UUID customerId, UUID orderId, UpdateCustomerPartOrderRequestDTO request);

    CustomerPartOrderResponseDTO cancelOrder(UUID customerId, UUID orderId, CancelCustomerPartOrderRequestDTO request);

    List<CustomerPartOrderResponseDTO> listAllOrders(
            CustomerPartOrderStatus status, CustomerPartOrderType orderType, String keyword);

    CustomerPartOrderResponseDTO confirmOrder(UUID orderId);

    CustomerPartOrderResponseDTO completeOrder(UUID orderId);

    CustomerPartOrderResponseDTO staffCancelOrder(UUID orderId, CancelCustomerPartOrderRequestDTO request);
}
