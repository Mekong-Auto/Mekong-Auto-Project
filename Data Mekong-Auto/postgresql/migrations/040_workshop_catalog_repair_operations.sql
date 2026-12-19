INSERT INTO public.service_operations
    (operation_code, name, category, standard_labor_hours, default_hourly_rate, model, active)
VALUES
    ('CABIN_AIR_FILTER_REPLACEMENT', 'Thay lọc gió điều hoà', 'HVAC', 0.30, 350000.00, NULL, TRUE),
    ('FRONT_BRAKE_PAD_REPLACEMENT', 'Thay má phanh trước', 'BRAKE', 1.00, 350000.00, NULL, TRUE)
ON CONFLICT (operation_code) DO NOTHING;
