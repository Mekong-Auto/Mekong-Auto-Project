-- =========================================================================
-- MEKONG AUTO 3S - SQL SERVER 2022 DEVELOPER DATABASE INITIALIZATION
-- =========================================================================

IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'mekong_identity')
BEGIN
    CREATE DATABASE mekong_identity;
END
GO

IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'mekong_sales')
BEGIN
    CREATE DATABASE mekong_sales;
END
GO

IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'mekong_vehicle')
BEGIN
    CREATE DATABASE mekong_vehicle;
END
GO

IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'mekong_workshop')
BEGIN
    CREATE DATABASE mekong_workshop;
END
GO

IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'mekong_parts')
BEGIN
    CREATE DATABASE mekong_parts;
END
GO

IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'mekong_finance')
BEGIN
    CREATE DATABASE mekong_finance;
END
GO

-- Cấu hình Snapshot Isolation cho phép đọc đồng thời và khóa dòng chống trùng lặp
ALTER DATABASE mekong_vehicle SET READ_COMMITTED_SNAPSHOT ON;
ALTER DATABASE mekong_parts SET READ_COMMITTED_SNAPSHOT ON;
GO

