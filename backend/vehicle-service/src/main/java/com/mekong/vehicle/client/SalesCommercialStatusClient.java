package com.mekong.vehicle.client;

import java.util.Collection;
import java.util.Map;

public interface SalesCommercialStatusClient {
    SalesCommercialStatusClient NOOP = vins -> Map.of();

    Map<String, VehicleSalesStatus> lookupBatch(Collection<String> vins);
}
