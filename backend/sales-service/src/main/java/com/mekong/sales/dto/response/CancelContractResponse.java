package com.mekong.sales.dto.response;

import com.mekong.sales.entity.VinReservationStatus;

public record CancelContractResponse(ContractResponse contract, VinReservationStatus reservationStatus) { }
