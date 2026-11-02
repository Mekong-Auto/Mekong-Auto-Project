-- Mekong Auto 3S - SQL Server database bootstrap
-- Run with sqlcmd against master. Safe to run repeatedly.
IF DB_ID(N'mekong_identity') IS NULL CREATE DATABASE mekong_identity;
IF DB_ID(N'mekong_sales') IS NULL CREATE DATABASE mekong_sales;
IF DB_ID(N'mekong_vehicle') IS NULL CREATE DATABASE mekong_vehicle;
IF DB_ID(N'mekong_workshop') IS NULL CREATE DATABASE mekong_workshop;
IF DB_ID(N'mekong_parts') IS NULL CREATE DATABASE mekong_parts;
IF DB_ID(N'mekong_finance') IS NULL CREATE DATABASE mekong_finance;
GO

ALTER DATABASE mekong_identity SET READ_COMMITTED_SNAPSHOT ON;
ALTER DATABASE mekong_sales SET READ_COMMITTED_SNAPSHOT ON;
ALTER DATABASE mekong_vehicle SET READ_COMMITTED_SNAPSHOT ON;
ALTER DATABASE mekong_workshop SET READ_COMMITTED_SNAPSHOT ON;
ALTER DATABASE mekong_parts SET READ_COMMITTED_SNAPSHOT ON;
ALTER DATABASE mekong_finance SET READ_COMMITTED_SNAPSHOT ON;
GO
