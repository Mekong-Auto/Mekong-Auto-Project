USE mekong_workshop;
GO
IF OBJECT_ID(N'dbo.customer_vehicles', N'U') IS NULL
CREATE TABLE dbo.customer_vehicles (
 vin VARCHAR(17) PRIMARY KEY,
 license_plate VARCHAR(16) NOT NULL,
 customer_id UNIQUEIDENTIFIER NOT NULL,
 brand NVARCHAR(32) NOT NULL,
 model NVARCHAR(64) NOT NULL,
 production_year SMALLINT NOT NULL,
 current_mileage INT NOT NULL DEFAULT 0 CHECK (current_mileage >= 0)
);
IF OBJECT_ID(N'dbo.service_appointments', N'U') IS NULL
CREATE TABLE dbo.service_appointments (
 appointment_id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
 vin VARCHAR(17) NOT NULL,
 customer_id UNIQUEIDENTIFIER NOT NULL,
 service_advisor_id UNIQUEIDENTIFIER NULL,
 scheduled_time DATETIME2(3) NOT NULL,
 mileage_milestone INT NULL,
 appointment_type VARCHAR(24) NOT NULL CHECK (appointment_type IN ('PERIODIC_MAINTENANCE','RECALL','GENERAL_REPAIR')),
 status VARCHAR(16) NOT NULL CHECK (status IN ('BOOKED','ARRIVED','CANCELLED'))
);
IF OBJECT_ID(N'dbo.job_cards', N'U') IS NULL
CREATE TABLE dbo.job_cards (
 job_card_id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
 job_card_number VARCHAR(32) NOT NULL UNIQUE,
 vin VARCHAR(17) NOT NULL,
 customer_id UNIQUEIDENTIFIER NOT NULL,
 service_advisor_id UNIQUEIDENTIFIER NOT NULL,
 foreman_id UNIQUEIDENTIFIER NOT NULL,
 intake_odometer INT NOT NULL CHECK (intake_odometer >= 0),
 fuel_level VARCHAR(16) NOT NULL,
 intake_images NVARCHAR(MAX) NOT NULL DEFAULT '[]',
 initial_symptoms NVARCHAR(MAX) NOT NULL,
 status VARCHAR(24) NOT NULL CHECK (status IN ('INTAKE','QUOTED','CUSTOMER_APPROVED','IN_PROGRESS','QC_PENDING','QC_PASSED','PAYMENT_PENDING','COMPLETED','CLOSED')),
 start_time DATETIME2(3) NULL,
 end_time DATETIME2(3) NULL,
 created_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME()
);
IF OBJECT_ID(N'dbo.service_quotations', N'U') IS NULL
CREATE TABLE dbo.service_quotations (
 quotation_id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
 job_card_id UNIQUEIDENTIFIER NOT NULL,
 total_labor_cost DECIMAL(15,2) NOT NULL DEFAULT 0,
 total_parts_cost DECIMAL(15,2) NOT NULL DEFAULT 0,
 tax_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
 grand_total DECIMAL(15,2) NOT NULL,
 customer_approved_at DATETIME2(3) NULL,
 status VARCHAR(24) NOT NULL CHECK (status IN ('DRAFT','SENT_TO_CUSTOMER','PARTIALLY_APPROVED','APPROVED','REJECTED'))
);
IF OBJECT_ID(N'dbo.service_bays', N'U') IS NULL
CREATE TABLE dbo.service_bays (
 bay_id SMALLINT IDENTITY(1,1) PRIMARY KEY,
 bay_number VARCHAR(16) NOT NULL UNIQUE,
 bay_type VARCHAR(20) NOT NULL CHECK (bay_type IN ('QUICK_SERVICE','HEAVY_REPAIR','PAINT_BODY','WASH')),
 is_active BIT NOT NULL DEFAULT 1
);
IF OBJECT_ID(N'dbo.job_tasks', N'U') IS NULL
CREATE TABLE dbo.job_tasks (
 task_id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
 job_card_id UNIQUEIDENTIFIER NOT NULL,
 bay_id SMALLINT NULL,
 technician_id UNIQUEIDENTIFIER NULL,
 task_name NVARCHAR(128) NOT NULL,
 standard_labor_hours DECIMAL(4,2) NOT NULL CHECK (standard_labor_hours >= 0),
 hourly_rate DECIMAL(15,2) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','DISPATCHED','IN_PROGRESS','PAUSED','FINISHED')),
 started_at DATETIME2(3) NULL,
 finished_at DATETIME2(3) NULL
);
IF OBJECT_ID(N'dbo.qc_inspections', N'U') IS NULL
CREATE TABLE dbo.qc_inspections (
 qc_id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
 job_card_id UNIQUEIDENTIFIER NOT NULL,
 inspector_id UNIQUEIDENTIFIER NOT NULL,
 test_drive_required BIT NOT NULL DEFAULT 0,
 checklist_items NVARCHAR(MAX) NOT NULL,
 result VARCHAR(8) NOT NULL CHECK (result IN ('PASSED','FAILED')),
 failure_reason NVARCHAR(1000) NULL,
 inspected_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
DECLARE @i INT = 1;
WHILE @i <= 25
BEGIN
    IF NOT EXISTS (SELECT 1 FROM dbo.service_bays WHERE bay_number = CONCAT('BAY-', RIGHT(CONCAT('0', @i), 2)))
        INSERT dbo.service_bays(bay_number, bay_type) VALUES (CONCAT('BAY-', RIGHT(CONCAT('0', @i), 2)), 'QUICK_SERVICE');
    SET @i += 1;
END;
GO
