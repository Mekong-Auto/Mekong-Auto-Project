USE mekong_parts;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
IF OBJECT_ID(N'dbo.parts', N'U') IS NULL
CREATE TABLE dbo.parts (
 part_id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
 part_number VARCHAR(64) NOT NULL UNIQUE,
 part_name NVARCHAR(128) NOT NULL,
 unit VARCHAR(16) NOT NULL,
 unit_cost DECIMAL(15,2) NOT NULL CHECK (unit_cost >= 0),
 retail_price DECIMAL(15,2) NOT NULL,
 warranty_months SMALLINT NOT NULL DEFAULT 0,
 min_safety_stock INT NOT NULL DEFAULT 0,
 CONSTRAINT CK_parts_retail_price CHECK (retail_price >= unit_cost)
);
IF OBJECT_ID(N'dbo.part_inventory', N'U') IS NULL
CREATE TABLE dbo.part_inventory (
 inventory_id INT IDENTITY(1,1) PRIMARY KEY,
 part_id UNIQUEIDENTIFIER NOT NULL UNIQUE,
 warehouse_location NVARCHAR(64) NOT NULL,
 quantity_on_hand INT NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
 quantity_reserved INT NOT NULL DEFAULT 0 CHECK (quantity_reserved >= 0),
 quantity_available AS (quantity_on_hand - quantity_reserved) PERSISTED,
 CONSTRAINT CK_part_inventory_reserved CHECK (quantity_on_hand >= quantity_reserved)
);
IF OBJECT_ID(N'dbo.job_card_parts', N'U') IS NULL
CREATE TABLE dbo.job_card_parts (
 item_id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
 job_card_id UNIQUEIDENTIFIER NOT NULL,
 part_id UNIQUEIDENTIFIER NOT NULL,
 quantity_requested INT NOT NULL CHECK (quantity_requested > 0),
 quantity_issued INT NOT NULL DEFAULT 0 CHECK (quantity_issued >= 0),
 unit_price DECIMAL(15,2) NOT NULL,
 status VARCHAR(20) NOT NULL CHECK (status IN ('DRAFT','WAITING_APPROVAL','APPROVED','RESERVED','OUT_OF_STOCK','ISSUED','RETURNED')),
 issued_by UNIQUEIDENTIFIER NULL,
 issued_at DATETIME2(3) NULL
);
IF OBJECT_ID(N'dbo.parts_purchase_orders', N'U') IS NULL
CREATE TABLE dbo.parts_purchase_orders (
 po_id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
 po_number VARCHAR(32) NOT NULL UNIQUE,
 created_by UNIQUEIDENTIFIER NOT NULL,
 order_status VARCHAR(20) NOT NULL CHECK (order_status IN ('DRAFT','ORDERED_FACTORY','IN_TRANSIT','RECEIVED')),
 expected_delivery_date DATE NULL,
 created_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME()
);
IF OBJECT_ID(N'dbo.parts_po_items', N'U') IS NULL
CREATE TABLE dbo.parts_po_items (
 po_item_id INT IDENTITY(1,1) PRIMARY KEY,
 po_id UNIQUEIDENTIFIER NOT NULL,
 part_id UNIQUEIDENTIFIER NOT NULL,
 quantity_ordered INT NOT NULL CHECK (quantity_ordered > 0),
 quantity_received INT NOT NULL DEFAULT 0 CHECK (quantity_received >= 0)
);
GO
