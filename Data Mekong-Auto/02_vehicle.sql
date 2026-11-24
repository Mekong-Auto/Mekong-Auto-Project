USE mekong_vehicle;
GO
IF OBJECT_ID(N'dbo.vehicle_models', N'U') IS NULL
CREATE TABLE dbo.vehicle_models (
 model_id INT IDENTITY(1,1) PRIMARY KEY,
 model_code VARCHAR(32) NOT NULL UNIQUE,
 model_name NVARCHAR(64) NOT NULL,
 segment VARCHAR(16) NOT NULL,
 manufacturer NVARCHAR(64) NOT NULL
);
IF OBJECT_ID(N'dbo.vehicle_variants', N'U') IS NULL
CREATE TABLE dbo.vehicle_variants (
 variant_id INT IDENTITY(1,1) PRIMARY KEY,
 model_id INT NOT NULL,
 variant_name NVARCHAR(64) NOT NULL,
 color_code VARCHAR(16) NOT NULL,
 engine_type VARCHAR(32) NOT NULL,
 transmission VARCHAR(32) NOT NULL,
 listed_price DECIMAL(15,2) NOT NULL CHECK (listed_price > 0),
 CONSTRAINT FK_vehicle_variants_model FOREIGN KEY (model_id) REFERENCES dbo.vehicle_models(model_id)
);
IF OBJECT_ID(N'dbo.vehicle_inventory', N'U') IS NULL
CREATE TABLE dbo.vehicle_inventory (
 vin VARCHAR(17) NOT NULL PRIMARY KEY,
 variant_id INT NOT NULL,
 engine_number VARCHAR(32) NOT NULL UNIQUE,
 color NVARCHAR(32) NOT NULL,
 status VARCHAR(20) NOT NULL CHECK (status IN ('INCOMING','IN_WAREHOUSE','DISPLAY','TEST_DRIVE','HOLD','SOLD','DELIVERED')),
 location NVARCHAR(64) NOT NULL,
 pdi_status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (pdi_status IN ('PENDING','PASSED','FAILED')),
 pdi_checked_by UNIQUEIDENTIFIER NULL,
 pdi_checked_at DATETIME2(3) NULL,
 arrival_date DATE NULL,
 created_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
 CONSTRAINT FK_vehicle_inventory_variant FOREIGN KEY (variant_id) REFERENCES dbo.vehicle_variants(variant_id)
);
GO
