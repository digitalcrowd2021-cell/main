-- MySQL dump 10.13  Distrib 9.1.0, for Win64 (x86_64)
--
-- Host: localhost    Database: cooperative_society
-- ------------------------------------------------------
-- Server version	9.1.0

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Current Database: `cooperative_society`
--

/*!40000 DROP DATABASE IF EXISTS `cooperative_society`*/;

CREATE DATABASE IF NOT EXISTS `cooperative_society` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE `cooperative_society`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

--
-- Table structure for table `account_heads`
--

DROP TABLE IF EXISTS `account_heads`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `account_heads` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `account_type` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `parent_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_cash` tinyint(1) NOT NULL DEFAULT '0',
  `is_bank` tinyint(1) NOT NULL DEFAULT '0',
  `is_system` tinyint(1) NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_account_heads_society_code` (`society_id`,`code`),
  KEY `ix_account_heads_parent` (`parent_id`),
  CONSTRAINT `fk_account_heads_parent` FOREIGN KEY (`parent_id`) REFERENCES `account_heads` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_account_heads_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `account_heads`
--

LOCK TABLES `account_heads` WRITE;
/*!40000 ALTER TABLE `account_heads` DISABLE KEYS */;
INSERT INTO `account_heads` VALUES ('16d4e945-c3a6-11f1-b9a5-0a0027000014','11111111-1111-1111-1111-111111111111','5200','Salary','expense',NULL,0,0,0,1,'2026-10-09 11:25:54.011522','2026-10-09 11:25:54.011522'),('16d4e9b7-c3a6-11f1-b9a5-0a0027000014','11111111-1111-1111-1111-111111111111','5300','Rent','expense',NULL,0,0,0,1,'2026-10-09 11:25:54.011522','2026-10-09 11:25:54.011522'),('16d4e9e0-c3a6-11f1-b9a5-0a0027000014','11111111-1111-1111-1111-111111111111','5400','Electricity','expense',NULL,0,0,0,1,'2026-10-09 11:25:54.011522','2026-10-09 11:25:54.011522'),('16d4ea01-c3a6-11f1-b9a5-0a0027000014','11111111-1111-1111-1111-111111111111','5500','Stationery & Printing','expense',NULL,0,0,0,1,'2026-10-09 11:25:54.011522','2026-10-09 11:25:54.011522'),('16d4ea23-c3a6-11f1-b9a5-0a0027000014','11111111-1111-1111-1111-111111111111','5600','Travel','expense',NULL,0,0,0,1,'2026-10-09 11:25:54.011522','2026-10-09 11:25:54.011522'),('16d4ea44-c3a6-11f1-b9a5-0a0027000014','11111111-1111-1111-1111-111111111111','5700','Audit Fees','expense',NULL,0,0,0,1,'2026-10-09 11:25:54.011522','2026-10-09 11:25:54.011522'),('16d4ea65-c3a6-11f1-b9a5-0a0027000014','11111111-1111-1111-1111-111111111111','5800','Miscellaneous','expense',NULL,0,0,0,1,'2026-10-09 11:25:54.011522','2026-10-09 11:25:54.011522'),('1b223c8f-c2ec-4422-8a1c-ed4b2fa0e44d','11111111-1111-1111-1111-111111111111','2200','Recurring Deposits','liability',NULL,0,0,1,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('2f40280b-dec1-4a95-89f6-aa2375d8df79','11111111-1111-1111-1111-111111111111','4000','Interest Income on Loans','income',NULL,0,0,1,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('3ade411f-5cb7-4ae8-b77a-2b972a4f60b9','11111111-1111-1111-1111-111111111111','3100','Reserve Fund','equity',NULL,0,0,1,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('3d0cfef3-c52a-4b1c-9047-c86cd42ee1ba','11111111-1111-1111-1111-111111111111','2000','Member Savings Deposits','liability',NULL,0,0,1,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('44f31b6c-9c0d-413a-8415-5f59fb7de6a6','11111111-1111-1111-1111-111111111111','1200','Loans to Members','asset',NULL,0,0,1,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('4bb47235-37bb-41c4-abfd-cdb522842f14','11111111-1111-1111-1111-111111111111','1010','Bank Account','asset',NULL,0,1,1,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('4ffdc9bc-ef9c-4411-8d01-e71039fea673','11111111-1111-1111-1111-111111111111','1300','Interest Receivable','asset',NULL,0,0,1,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('6220412c-e4e2-4b35-be92-c5abe529939e','11111111-1111-1111-1111-111111111111','1000','Cash in Hand','asset',NULL,1,0,1,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('721541e7-1d08-41c1-a84c-750104c5bae2','11111111-1111-1111-1111-111111111111','2100','Fixed Deposits','liability',NULL,0,0,1,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('7aa3f1ff-7beb-427f-a142-d72490717561','11111111-1111-1111-1111-111111111111','2300','Recurring Deposit Liability','liability',NULL,0,0,1,1,'2026-08-26 08:20:04.039458','2026-08-26 08:20:04.039458'),('895a0bcb-0f98-4d25-9d51-06174054a16d','11111111-1111-1111-1111-111111111111','5100','Operating Expenses','expense',NULL,0,0,1,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('91b2f452-1dea-4427-bf88-6224f2a1fdbd','11111111-1111-1111-1111-111111111111','3000','Share Capital','equity',NULL,0,0,1,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('9f3db452-820e-4f52-91aa-0032570d5057','11111111-1111-1111-1111-111111111111','5000','Interest Expense on Deposits','expense',NULL,0,0,1,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('fce38f72-b204-409b-8261-510b9ebe3c7d','11111111-1111-1111-1111-111111111111','4100','Fees and Charges','income',NULL,0,0,1,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578');
/*!40000 ALTER TABLE `account_heads` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `audit_logs`
--

DROP TABLE IF EXISTS `audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `audit_logs` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_name` varchar(190) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `action` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `module` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `record_id` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `old_value` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin,
  `new_value` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin,
  `ip_address` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `ix_audit_created` (`created_at`),
  KEY `ix_audit_module` (`module`),
  KEY `ix_audit_action` (`action`),
  KEY `ix_audit_user` (`user_id`),
  CONSTRAINT `audit_logs_chk_1` CHECK (json_valid(`old_value`)),
  CONSTRAINT `audit_logs_chk_2` CHECK (json_valid(`new_value`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_logs`
--

LOCK TABLES `audit_logs` WRITE;
/*!40000 ALTER TABLE `audit_logs` DISABLE KEYS */;
INSERT INTO `audit_logs` VALUES ('071f2805-4ddc-4943-b347-ed19bd598107','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','approve','kyc','614740ae-7c97-4498-9682-53129977163b','KYC marked verified',NULL,'{\"kyc_status\":\"verified\",\"remarks\":null}','::1','2026-08-28 17:43:13.131359'),('18ca8a42-009f-46d7-a997-675f710bc100','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-27 20:11:19.761160'),('192d9d7c-5549-4b32-ad2a-cded1d62e940','00000000-0000-4000-8000-000000000001','System Administrator','create','members','614740ae-7c97-4498-9682-53129977163b','Registered member MEM-000016',NULL,'{\"full_name\":\"saleh mohiuddin\",\"guardian_name\":\"Mohammed Khalid Mohiuddin\",\"date_of_birth\":\"2005-05-23\",\"gender\":\"male\",\"mobile\":\"7997162074\",\"email\":\"salehmohiuddin0786@gmail.com\",\"address\":\"adilabad\\nSapthagiri Nagar Colony, Rethibowli, Gudimalkapur\",\"city\":\"hyd\",\"district\":\"adb\",\"state\":\"Telangana\",\"pincode\":\"504001\",\"occupation\":\"student\",\"status\":\"active\",\"joined_date\":\"2026-08-26\",\"remarks\":\"\",\"kyc\":{\"aadhaar_number\":\"\",\"pan_number\":\"\",\"voter_id\":\"\",\"other_id_type\":\"\",\"other_id_number\":\"\",\"kyc_status\":\"pending\",\"remarks\":\"\"},\"nominees\":[]}','::1','2026-08-26 17:25:43.599105'),('1f3dcb00-a93a-4c82-9ae0-d0aa9e7a4216','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-26 17:42:52.160268'),('22dacfb4-3d13-4a48-b867-381724b38cd6','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','create','loans','b3972826-c196-455c-a7c0-eee8ad40b908','Loan application LA/000002',NULL,'{\"member_id\":\"614740ae-7c97-4498-9682-53129977163b\",\"product_id\":\"3b17d472-f00f-4742-867f-341116f9ac29\",\"requested_amount\":50000,\"tenure_months\":24,\"interest_rate\":14,\"purpose\":\"\",\"applied_date\":\"2026-08-28\",\"first_due_date\":\"\",\"guarantors\":[],\"documents\":[{\"doc_type\":\"Loan application form\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":true},{\"doc_type\":\"Aadhaar copy\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":true},{\"doc_type\":\"PAN copy\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":false},{\"doc_type\":\"Salary / income proof\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":true},{\"doc_type\":\"Promissory note\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":false},{\"doc_type\":\"Guarantor consent letter\",\"party\":\"guarantor\",\"reference\":\"\",\"is_received\":false}]}','::1','2026-08-28 17:32:26.234234'),('2596bbac-0784-4ccd-97ed-c8b886b40b27','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-26 17:49:13.913745'),('25b9bdd3-739a-42d7-a1ed-982ea21a5462','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','create','users','cf376f33-9755-42f2-8280-f50a077f248a','Role accountant assigned',NULL,'{\"role\":\"accountant\",\"assigned\":true}','::1','2026-08-26 17:47:56.444357'),('2ad62277-8a56-40c3-907a-b1fae531f23e','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'2401:4900:936e:e244:cd70:1224:eedf:fb51','2026-08-31 16:17:34.455160'),('2c1759b4-acd5-47d2-8141-33075f127326','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','create','members','1685c4e1-ec82-43cb-bbe7-8159e057fb91','Registered member MEM-000017',NULL,'{\"full_name\":\"afnan ahmed\",\"guardian_name\":\"abdul nyeem\",\"date_of_birth\":\"2004-12-22\",\"gender\":\"male\",\"mobile\":\"7993805314\",\"email\":\"salehmohiuddin0786@gmail.com\",\"address\":\"adilabad\",\"city\":\"hyd\",\"district\":\"adilabad\",\"state\":\"Telangana\",\"pincode\":\"504001\",\"occupation\":\"student \",\"status\":\"active\",\"password\":\"Afnan@123\",\"joined_date\":\"2026-08-28\",\"remarks\":\"\",\"kyc\":{\"aadhaar_number\":\"556612417231\",\"pan_number\":\"\",\"voter_id\":\"\",\"other_id_type\":\"\",\"other_id_number\":\"\",\"kyc_status\":\"pending\",\"remarks\":\"\"},\"nominees\":[]}','::1','2026-08-28 17:46:03.642504'),('30454bb2-bee3-4463-8950-c8c9b89dc9ef','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'2401:4900:936e:e244:cd70:1224:eedf:fb51','2026-08-31 16:01:11.466360'),('30a4bb92-d061-4dcc-bf34-d87bf45803d3','00000000-0000-4000-8000-000000000001','System Administrator','create','savings','848de93a-a37c-46c8-8e06-db749e46f52d','Opened savings account SB-000001',NULL,'{\"member_id\":\"614740ae-7c97-4498-9682-53129977163b\",\"interest_rate\":4,\"opened_date\":\"2026-08-26\",\"opening_amount\":500,\"payment_mode\":\"cash\"}','::1','2026-08-26 17:26:16.478770'),('353877f6-04c2-4913-bb73-b4014669d628','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'::1','2026-08-30 23:12:53.619424'),('36c8500d-e01c-41df-85d9-68bdfc14aac0','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-28 17:36:45.696656'),('36d81210-3a1b-419a-b2c9-99ec6a931cc0','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','delete','permissions','b8b6f321-1c2d-47d2-b7e8-a95dfea20158','Permission revoked from role society_admin',NULL,'{\"role\":\"society_admin\",\"allowed\":false}','::1','2026-08-26 17:59:26.664739'),('37e40d35-a69f-4bb8-8c0d-1c3160e1774a','00000000-0000-4000-8000-000000000001','System Administrator','approve','kyc','614740ae-7c97-4498-9682-53129977163b','KYC marked verified',NULL,'{\"kyc_status\":\"verified\",\"remarks\":null}','::1','2026-08-26 17:25:53.652055'),('38c99b27-8a85-4545-8394-e09fe66080a6','00000000-0000-4000-8000-000000000001','System Administrator','create','loans','41e53ea1-669d-4a90-8915-6d8786204685','Loan application LA/000001',NULL,'{\"member_id\":\"614740ae-7c97-4498-9682-53129977163b\",\"product_id\":\"77164f95-6590-4d90-9f10-69879e409f78\",\"requested_amount\":50000,\"tenure_months\":12,\"interest_rate\":12,\"purpose\":\"\",\"applied_date\":\"2026-08-26\",\"first_due_date\":\"2026-08-27\",\"guarantors\":[],\"documents\":[{\"doc_type\":\"Loan application form\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":true},{\"doc_type\":\"Aadhaar copy\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":false},{\"doc_type\":\"PAN copy\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":false},{\"doc_type\":\"Salary / income proof\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":false},{\"doc_type\":\"Promissory note\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":false},{\"doc_type\":\"Guarantor consent letter\",\"party\":\"guarantor\",\"reference\":\"\",\"is_received\":false}]}','::1','2026-08-26 17:27:28.376123'),('3f5627f2-2a12-479a-9a0c-4b8c1d446f56','00000000-0000-4000-8000-000000000001','System Administrator','create','deposits','f252a252-2149-4776-bd33-59f788c280ee','Opened deposit account FD-000001',NULL,'{\"member_id\":\"614740ae-7c97-4498-9682-53129977163b\",\"product_id\":\"df1bb16b-6dd8-499e-977e-079d53a029ef\",\"amount\":1000,\"tenure_months\":12,\"opened_date\":\"2026-08-26\",\"payment_mode\":\"cash\",\"nominee_name\":\"\",\"remarks\":\"\"}','::1','2026-08-26 17:26:43.011093'),('41732ea3-7909-40cd-b516-e59e9e7a4524','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'103.160.26.211','2026-08-30 23:06:45.419169'),('421532e8-e958-46e4-b573-286a055e69d1','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-31 17:10:18.126227'),('468bff7e-02cd-47ea-917e-362065afaaa8','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'103.160.26.211','2026-08-31 00:06:21.168923'),('47131ddd-d183-4a97-9c2f-2cc7f5e453cf',NULL,'saleh mohiuddin','request','members','614740ae-7c97-4498-9682-53129977163b','Password reset requested by member MEM-000016',NULL,NULL,'::1','2026-08-28 17:39:02.436985'),('54999bca-6117-4e14-8fe8-1d32144c134e','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','update','users','00000000-0000-4000-8000-000000000001','Staff account activated',NULL,NULL,'::1','2026-08-26 17:59:18.627857'),('59144ad4-b871-4d39-bea2-1c23c4a46c9e','00000000-0000-4000-8000-000000000001','System Administrator','reverse','expenses','04e4591c-fb48-4a75-8c10-fe5c7342a4ad','Reversed expense voucher EXP-0001 (₹450): Entered duplicate bill by mistake','{\"voucher_number\":\"EXP-0001\",\"amount\":450,\"account_name\":\"Stationery & Printing\"}','{\"reversal_reason\":\"Entered duplicate bill by mistake\",\"reversed_at\":\"2026-10-09T05:59:41.830Z\",\"reversal_journal_id\":\"a8f1302d-40d8-4e9b-a3ae-58ec8ed9c422\"}','::1','2026-10-09 11:29:41.830850'),('59700a62-3ce0-4087-b77e-54dc6ee4c613','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','create','users','cf376f33-9755-42f2-8280-f50a077f248a','Role loan_officer assigned',NULL,'{\"role\":\"loan_officer\",\"assigned\":true}','::1','2026-08-26 17:47:57.588558'),('5ff5bebc-78a6-4f7e-9232-a5363f0f6d19','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','collection','deposits','dd11435d-bc6b-4d5f-a0db-24b9693fe011','Deposit transaction DTX-000002 / receipt RCP-000004',NULL,'{\"deposit_account_id\":\"51b3c4e3-3a9c-4e5a-a5b7-cc9513a4bd90\",\"txn_type\":\"collection\",\"amount\":1000,\"payment_mode\":\"cash\",\"collection_date\":\"2026-08-28\",\"txn_date\":\"2026-08-28\",\"narration\":\"\"}','::1','2026-08-28 17:49:04.013103'),('62c031e5-b3da-4687-a222-ee23cfbc3329','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'::1','2026-08-26 17:24:34.768018'),('65ba2ddf-8f9d-4111-be69-27e9833e88c8','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'103.160.26.211','2026-08-31 07:29:25.819778'),('6671a36f-b128-4b9a-ba3a-aa34b0ad12fa','00000000-0000-4000-8000-000000000001','System Administrator','create','expenses','04e4591c-fb48-4a75-8c10-fe5c7342a4ad','Recorded expense voucher EXP-0001 for ₹450 under Stationery & Printing (BANK)',NULL,'{\"voucher_number\":\"EXP-0001\",\"account\":\"Stationery & Printing\",\"account_code\":\"5500\",\"amount\":450,\"payment_mode\":\"bank\",\"paid_to\":\"City Stationers\",\"reference_no\":\"INV-1092\",\"expense_date\":\"2026-10-09\"}','::1','2026-10-09 11:29:41.751825'),('67963e4c-3ff2-467b-a11c-77214280a1c1','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-30 23:11:51.891324'),('685d0f30-8602-4e50-aae2-f15894668f98','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-26 17:44:41.940710'),('6f89d107-4dff-4432-87a3-4b3fa4b8fe9a','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','create','users','cf376f33-9755-42f2-8280-f50a077f248a','Role cashier assigned',NULL,'{\"role\":\"cashier\",\"assigned\":true}','::1','2026-08-26 17:47:58.684925'),('74b288af-52a7-4018-9a62-b2fb808bab0e','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','create','deposits','51b3c4e3-3a9c-4e5a-a5b7-cc9513a4bd90','Opened deposit account RD-000001',NULL,'{\"member_id\":\"1685c4e1-ec82-43cb-bbe7-8159e057fb91\",\"product_id\":\"cdf22ff4-45b5-44d3-a6df-98710b3b8269\",\"amount\":10000,\"installment_amount\":500,\"tenure_months\":12,\"opened_date\":\"2026-08-28\",\"payment_mode\":\"cash\",\"nominee_name\":\"\",\"remarks\":\"\"}','::1','2026-08-28 17:48:14.162900'),('74e983de-5d11-4129-baba-85f5d57239e7','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-26 17:49:06.745912'),('77350a69-740e-407f-a2d4-47f794d1479e','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'2401:4900:936e:e244:cd70:1224:eedf:fb51','2026-08-31 16:18:30.282678'),('7be30ef5-1130-408f-ac77-b0f0062e9a5c','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'::1','2026-08-31 07:34:23.941048'),('7f0f4205-be4b-4e66-ae51-9f024009acfd','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','update','users','00000000-0000-4000-8000-000000000001','Staff account activated',NULL,NULL,'::1','2026-08-26 17:49:28.220422'),('8560ed3b-ccc3-4959-9fdb-5a693142d154','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','create','users','cf376f33-9755-42f2-8280-f50a077f248a','Role staff assigned',NULL,'{\"role\":\"staff\",\"assigned\":true}','::1','2026-08-26 17:47:59.683994'),('8831a2f7-8725-4a46-89a8-057d9700b287','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-28 18:54:02.940735'),('8e0fc3cb-4d70-4958-adbf-6716e70a9d97','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','create','users','cf376f33-9755-42f2-8280-f50a077f248a','Role society_admin assigned',NULL,'{\"role\":\"society_admin\",\"assigned\":true}','::1','2026-08-26 17:47:53.900362'),('8e75e99d-145e-4875-9879-faf6d753d83f','00000000-0000-4000-8000-000000000001','System Administrator','create','users','cf376f33-9755-42f2-8280-f50a077f248a','Role super_admin assigned',NULL,'{\"role\":\"super_admin\",\"assigned\":true}','::1','2026-08-26 17:28:01.755608'),('90c9ae8b-a705-4ffd-845c-9e12785588b3','00000000-0000-4000-8000-000000000001','System Administrator','update','users','00000000-0000-4000-8000-000000000001','Staff account deactivated',NULL,NULL,'::1','2026-08-26 17:28:04.217393'),('93eb5f48-fb6d-41e4-95a6-cf6d024d1d20','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-26 17:28:27.882156'),('95a9a2e4-8312-46bb-8e9a-40ccb99a2828','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'::1','2026-08-30 23:24:06.672057'),('9ae6fed4-a50c-46c9-94ad-b75b69ee5364','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-26 17:56:19.003114'),('9c605cd4-e9f1-4773-8167-e5c21297b1b4','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'103.160.26.150','2026-08-31 15:42:42.549037'),('a01d26f0-c049-4378-bca3-27b964c0154a','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'103.160.26.150','2026-08-31 16:17:27.811298'),('a07bc9d3-1716-4fd4-bcdf-77fcf76b7514','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','create','savings','c78cecc2-53ba-4453-a68a-cb962c38bb67','Opened savings account SB-000002',NULL,'{\"member_id\":\"1685c4e1-ec82-43cb-bbe7-8159e057fb91\",\"interest_rate\":4,\"opened_date\":\"2026-08-28\",\"opening_amount\":10000,\"payment_mode\":\"cash\"}','::1','2026-08-28 17:47:47.420249'),('a284ce44-d291-4a14-a49c-f8be65bec5b2','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'103.160.26.211','2026-08-31 07:15:19.402826'),('ab11d4ca-d1f6-4d77-84d9-fd3bd7b2be17','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'::1','2026-08-30 23:43:45.599432'),('af70d644-cc2e-4dcb-a125-7fd4ed76e166','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'::1','2026-08-30 23:56:57.378917'),('b017ca8f-2506-4f67-b7ff-6b9e7d57b7a1','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','interest','deposits','dcb98b32-07d1-486f-892b-7807d0f6bdd4','Deposit transaction DTX-000003 / receipt RCP-000005',NULL,'{\"deposit_account_id\":\"51b3c4e3-3a9c-4e5a-a5b7-cc9513a4bd90\",\"txn_type\":\"interest\",\"amount\":100,\"payment_mode\":\"cash\",\"collection_date\":\"2026-08-28\",\"txn_date\":\"2026-08-28\",\"narration\":\"\"}','::1','2026-08-28 18:34:33.068867'),('b030d838-a06d-478d-bebd-ee9bf7c45b5e','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','approve','loans','9b5e567b-8888-4629-860f-626e1c039975','Approved loan LA/000003',NULL,'{\"application_id\":\"9b5e567b-8888-4629-860f-626e1c039975\",\"decision\":\"approve\",\"approved_amount\":10000,\"first_due_date\":\"2026-09-08\",\"remarks\":\"\"}','::1','2026-08-28 17:51:57.998879'),('b35f6f84-db74-4699-95f9-abd538caa30a','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'::1','2026-08-26 17:51:25.122786'),('b5906cd0-fe7c-4f0c-a376-7dfe67b054e5','00000000-0000-4000-8000-000000000001','System Administrator','update','users','00000000-0000-4000-8000-000000000001','Staff account deactivated',NULL,NULL,'::1','2026-08-26 17:54:57.809085'),('b82b2e4b-0a00-47ba-99fb-9ce5750f54b5','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'103.160.26.211','2026-08-31 00:45:44.357867'),('b8debf4e-d7de-492d-91cb-054f580cf567','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-26 17:48:35.731129'),('c196bb26-89bc-4aec-8b4e-ea8ad53cbe80','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','approve','loans','b3972826-c196-455c-a7c0-eee8ad40b908','Approved loan LA/000002',NULL,'{\"application_id\":\"b3972826-c196-455c-a7c0-eee8ad40b908\",\"decision\":\"approve\",\"first_due_date\":\"\",\"remarks\":\"\"}','::1','2026-08-28 17:32:31.720541'),('c238b5a6-e88c-47eb-bf1a-669c7d750b1c','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','refund','deposits','0bf86885-3bac-421b-ad24-7b9ae445ac8a','Deposit transaction DTX-000004 / receipt RCP-000006',NULL,'{\"deposit_account_id\":\"51b3c4e3-3a9c-4e5a-a5b7-cc9513a4bd90\",\"txn_type\":\"refund\",\"amount\":100,\"payment_mode\":\"cash\",\"collection_date\":\"2026-08-28\",\"txn_date\":\"2026-08-28\",\"narration\":\"\"}','::1','2026-08-28 18:36:13.216484'),('c2a469a7-e8ad-435d-abbc-a02a002390fb','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'::1','2026-08-26 17:49:37.618507'),('c66bf672-3acb-4edc-93fb-675bbb4adaa9',NULL,'afnan ahmed','update','members','1685c4e1-ec82-43cb-bbe7-8159e057fb91','Member MEM-000017 changed their portal password',NULL,NULL,'::1','2026-08-28 17:55:11.398402'),('cda646b2-4b7a-4a21-a71d-1422af468e3e','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-26 17:46:08.754740'),('cdac418e-5f69-45b1-a03e-dd42326d1f4a','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-27 20:17:09.967809'),('d3f9e524-e435-43bc-9227-cade6c137679','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','approve','kyc','1685c4e1-ec82-43cb-bbe7-8159e057fb91','KYC marked verified',NULL,'{\"kyc_status\":\"verified\",\"remarks\":null}','::1','2026-08-28 17:47:22.716722'),('d4f9b3bb-a857-4eda-9f16-8bcae9104e64','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'103.160.26.211','2026-08-31 00:18:11.361051'),('d6566e95-7036-49b2-aae3-903c1511f6d9','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','create','users','cf376f33-9755-42f2-8280-f50a077f248a','Role manager assigned',NULL,'{\"role\":\"manager\",\"assigned\":true}','::1','2026-08-26 17:47:55.337142'),('d752a30c-b7c9-467f-a15e-68ed9f8cf40a','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'2401:4900:936e:e244:cd70:1224:eedf:fb51','2026-08-31 16:39:57.089143'),('dcf88ef0-9cc1-4a97-9c65-517653794efd','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'103.160.26.211','2026-08-31 00:26:40.757044'),('dffca07f-5290-400c-834d-f7243cebb165','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','create','permissions','b8b6f321-1c2d-47d2-b7e8-a95dfea20158','Permission granted to role society_admin',NULL,'{\"role\":\"society_admin\",\"allowed\":true}','::1','2026-08-26 17:59:28.035817'),('e0798243-3574-4268-a0d2-4ee17e96eef5','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-31 17:05:47.406664'),('e2120dae-7ea2-43bf-a02b-13516cf45e89','00000000-0000-4000-8000-000000000001','System Administrator','login','auth','00000000-0000-4000-8000-000000000001','Signed in as admin@society.local',NULL,NULL,'::1','2026-08-31 16:11:26.298739'),('e3109802-69ad-46f6-a53f-451ce328d765','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','disburse','loans','9b5e567b-8888-4629-860f-626e1c039975','Disbursed 10000.00 for loan LA/000003 by cash',NULL,'{\"amount\":10000,\"mode\":\"cash\",\"date\":\"2026-08-28\",\"available_before\":12500}','::1','2026-08-28 17:52:02.564638'),('e77e9baf-b1a1-47a3-8cba-f7d4bceb79be','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','create','loans','9b5e567b-8888-4629-860f-626e1c039975','Loan application LA/000003',NULL,'{\"member_id\":\"1685c4e1-ec82-43cb-bbe7-8159e057fb91\",\"product_id\":\"3b17d472-f00f-4742-867f-341116f9ac29\",\"requested_amount\":9998,\"tenure_months\":24,\"interest_rate\":14,\"purpose\":\"\",\"applied_date\":\"2026-08-28\",\"first_due_date\":\"2026-09-28\",\"guarantors\":[],\"documents\":[{\"doc_type\":\"Loan application form\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":true},{\"doc_type\":\"Aadhaar copy\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":true},{\"doc_type\":\"PAN copy\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":true},{\"doc_type\":\"Salary / income proof\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":true},{\"doc_type\":\"Promissory note\",\"party\":\"borrower\",\"reference\":\"\",\"is_received\":true},{\"doc_type\":\"Guarantor consent letter\",\"party\":\"guarantor\",\"reference\":\"\",\"is_received\":false}]}','::1','2026-08-28 17:51:34.673341'),('ea5a36b0-2848-4948-86da-7c12edffad4f','00000000-0000-4000-8000-000000000001','System Administrator','opening','deposits','e1b44997-02a2-478c-a117-a87814d49185','Deposit transaction DTX-000001 / receipt RCP-000002',NULL,'{\"deposit_account_id\":\"f252a252-2149-4776-bd33-59f788c280ee\",\"txn_type\":\"opening\",\"amount\":1000,\"payment_mode\":\"cash\",\"txn_date\":\"2026-08-26\",\"collection_date\":\"2026-08-26\",\"narration\":\"Opening deposit\"}',NULL,'2026-08-26 17:26:43.010662'),('eae95499-9914-474f-b98c-3aebce249942','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-26 17:29:56.640177'),('f9f560d2-453b-402c-b2bb-cebcd114358f','cf376f33-9755-42f2-8280-f50a077f248a','saleh mohiuddin','login','auth','cf376f33-9755-42f2-8280-f50a077f248a','Signed in as salehmohiuddin0786@gmail.com',NULL,NULL,'::1','2026-08-28 17:31:35.981033');
/*!40000 ALTER TABLE `audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `branches`
--

DROP TABLE IF EXISTS `branches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `branches` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `code` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `address` text COLLATE utf8mb4_unicode_ci,
  `city` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `contact_number` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_branches_society_code` (`society_id`,`code`),
  CONSTRAINT `fk_branches_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `branches`
--

LOCK TABLES `branches` WRITE;
/*!40000 ALTER TABLE `branches` DISABLE KEYS */;
INSERT INTO `branches` VALUES ('72855fcc-266b-4a05-8df8-8926612a2e5a','11111111-1111-1111-1111-111111111111','BR1','Governorpet Branch',NULL,'Vijayawada','+91 866 245 7789',1,'2026-08-26 05:19:37.262873','2026-08-26 05:19:37.262873'),('7c840f5c-78ed-4569-8b7d-768d447166bf','11111111-1111-1111-1111-111111111111','HO','Head Office',NULL,'Vijayawada','+91 866 245 7788',1,'2026-08-26 05:19:37.262873','2026-08-26 05:19:37.262873');
/*!40000 ALTER TABLE `branches` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `collection_batches`
--

DROP TABLE IF EXISTS `collection_batches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `collection_batches` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `batch_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `collection_date` date NOT NULL,
  `collector_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
  `cash_total` decimal(18,2) NOT NULL DEFAULT '0.00',
  `bank_total` decimal(18,2) NOT NULL DEFAULT '0.00',
  `transfer_total` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `remarks` text COLLATE utf8mb4_unicode_ci,
  `created_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `expected_cash` decimal(18,2) NOT NULL DEFAULT '0.00',
  `expected_bank` decimal(18,2) NOT NULL DEFAULT '0.00',
  `expected_transfer` decimal(18,2) NOT NULL DEFAULT '0.00',
  `expected_total` decimal(18,2) NOT NULL DEFAULT '0.00',
  `counted_cash` decimal(18,2) NOT NULL DEFAULT '0.00',
  `counted_bank` decimal(18,2) NOT NULL DEFAULT '0.00',
  `counted_transfer` decimal(18,2) NOT NULL DEFAULT '0.00',
  `counted_total` decimal(18,2) NOT NULL DEFAULT '0.00',
  `difference` decimal(18,2) NOT NULL DEFAULT '0.00',
  `reconciled_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reconciled_at` datetime(6) DEFAULT NULL,
  `closed_at` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_collection_batch_number` (`society_id`,`batch_number`),
  KEY `ix_collection_batch_date` (`collection_date`),
  KEY `ix_collection_batch_collector` (`collector_id`),
  KEY `fk_collection_batch_reconcile` (`reconciled_by`),
  CONSTRAINT `fk_collection_batch_collector` FOREIGN KEY (`collector_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_collection_batch_reconcile` FOREIGN KEY (`reconciled_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_collection_batch_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `collection_batches`
--

LOCK TABLES `collection_batches` WRITE;
/*!40000 ALTER TABLE `collection_batches` DISABLE KEYS */;
/*!40000 ALTER TABLE `collection_batches` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `deposit_accounts`
--

DROP TABLE IF EXISTS `deposit_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `deposit_accounts` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `product_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `account_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `deposit_type` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `principal_amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `installment_amount` decimal(18,2) DEFAULT NULL,
  `balance` decimal(18,2) NOT NULL DEFAULT '0.00',
  `interest_rate` decimal(6,2) NOT NULL DEFAULT '0.00',
  `tenure_months` int DEFAULT NULL,
  `opened_date` date NOT NULL,
  `maturity_date` date DEFAULT NULL,
  `maturity_amount` decimal(18,2) DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `closed_date` date DEFAULT NULL,
  `nominee_name` varchar(190) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `remarks` text COLLATE utf8mb4_unicode_ci,
  `created_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_deposit_accounts_number` (`society_id`,`account_number`),
  KEY `ix_deposit_accounts_member` (`member_id`),
  KEY `ix_deposit_accounts_product` (`product_id`),
  KEY `ix_deposit_accounts_type_status` (`deposit_type`,`status`),
  KEY `ix_deposit_accounts_maturity` (`maturity_date`),
  CONSTRAINT `fk_deposit_accounts_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_deposit_accounts_product` FOREIGN KEY (`product_id`) REFERENCES `deposit_products` (`id`),
  CONSTRAINT `fk_deposit_accounts_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `deposit_accounts`
--

LOCK TABLES `deposit_accounts` WRITE;
/*!40000 ALTER TABLE `deposit_accounts` DISABLE KEYS */;
INSERT INTO `deposit_accounts` VALUES ('51b3c4e3-3a9c-4e5a-a5b7-cc9513a4bd90','11111111-1111-1111-1111-111111111111','1685c4e1-ec82-43cb-bbe7-8159e057fb91','cdf22ff4-45b5-44d3-a6df-98710b3b8269','RD-000001','recurring',0.00,500.00,1000.00,6.50,12,'2026-08-28','2027-08-28',6211.25,'active',NULL,NULL,NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:48:14.160795','2026-08-28 18:36:13.210830'),('f252a252-2149-4776-bd33-59f788c280ee','11111111-1111-1111-1111-111111111111','614740ae-7c97-4498-9682-53129977163b','df1bb16b-6dd8-499e-977e-079d53a029ef','FD-000001','fixed',1000.00,NULL,1000.00,7.50,12,'2026-08-26','2027-08-26',1075.00,'active',NULL,NULL,NULL,'00000000-0000-4000-8000-000000000001','2026-08-26 17:26:42.987873','2026-08-26 17:26:43.002456');
/*!40000 ALTER TABLE `deposit_accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `deposit_products`
--

DROP TABLE IF EXISTS `deposit_products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `deposit_products` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `product_type` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `code` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `interest_rate` decimal(6,2) NOT NULL DEFAULT '0.00',
  `min_amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `max_amount` decimal(18,2) DEFAULT NULL,
  `min_tenure_months` int DEFAULT NULL,
  `max_tenure_months` int DEFAULT NULL,
  `installment_frequency` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'monthly',
  `premature_penalty_rate` decimal(6,2) NOT NULL DEFAULT '0.00',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_deposit_products_code` (`society_id`,`code`),
  CONSTRAINT `fk_deposit_products_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `deposit_products`
--

LOCK TABLES `deposit_products` WRITE;
/*!40000 ALTER TABLE `deposit_products` DISABLE KEYS */;
INSERT INTO `deposit_products` VALUES ('ccdb991d-7a04-4e77-aab6-472097527684','11111111-1111-1111-1111-111111111111','daily','DD001','Daily Deposit - Standard',5.00,10.00,NULL,1,60,'daily',0.00,1,'2026-08-26 08:20:04.039458','2026-08-26 08:20:04.039458'),('cdf22ff4-45b5-44d3-a6df-98710b3b8269','11111111-1111-1111-1111-111111111111','recurring','RD001','Recurring Deposit - Monthly',6.50,100.00,NULL,6,120,'monthly',1.00,1,'2026-08-26 08:20:04.039458','2026-08-26 08:20:04.039458'),('df1bb16b-6dd8-499e-977e-079d53a029ef','11111111-1111-1111-1111-111111111111','fixed','FD001','Fixed Deposit - 12 Months',7.50,1000.00,NULL,6,120,'onetime',1.00,1,'2026-08-26 08:20:04.039458','2026-08-26 08:20:04.039458');
/*!40000 ALTER TABLE `deposit_products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `deposit_transactions`
--

DROP TABLE IF EXISTS `deposit_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `deposit_transactions` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `deposit_account_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `txn_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `receipt_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `txn_type` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(18,2) NOT NULL,
  `balance_after` decimal(18,2) NOT NULL,
  `payment_mode` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cash',
  `collector_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `collection_date` date DEFAULT NULL,
  `txn_date` date NOT NULL,
  `narration` text COLLATE utf8mb4_unicode_ci,
  `journal_entry_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `is_reversed` tinyint(1) NOT NULL DEFAULT '0',
  `reversal_of` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reversed_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reversed_at` datetime(6) DEFAULT NULL,
  `reversal_reason` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_deposit_txn_number` (`society_id`,`txn_number`),
  UNIQUE KEY `uq_deposit_txn_receipt` (`society_id`,`receipt_number`),
  KEY `ix_deposit_txn_account` (`deposit_account_id`),
  KEY `ix_deposit_txn_member` (`member_id`),
  KEY `ix_deposit_txn_date` (`txn_date`),
  KEY `ix_deposit_txn_collection` (`collection_date`),
  KEY `ix_deposit_txn_collector` (`collector_id`),
  KEY `ix_deposit_txn_reversal` (`reversal_of`),
  KEY `ix_deposit_txn_journal` (`journal_entry_id`),
  CONSTRAINT `fk_deposit_txn_account` FOREIGN KEY (`deposit_account_id`) REFERENCES `deposit_accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_deposit_txn_collector` FOREIGN KEY (`collector_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_deposit_txn_journal` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_deposit_txn_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`),
  CONSTRAINT `fk_deposit_txn_reversal` FOREIGN KEY (`reversal_of`) REFERENCES `deposit_transactions` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_deposit_txn_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `deposit_transactions`
--

LOCK TABLES `deposit_transactions` WRITE;
/*!40000 ALTER TABLE `deposit_transactions` DISABLE KEYS */;
INSERT INTO `deposit_transactions` VALUES ('0bf86885-3bac-421b-ad24-7b9ae445ac8a','11111111-1111-1111-1111-111111111111','51b3c4e3-3a9c-4e5a-a5b7-cc9513a4bd90','1685c4e1-ec82-43cb-bbe7-8159e057fb91','DTX-000004','RCP-000006','refund',100.00,1000.00,'cash',NULL,'2026-08-28','2026-08-28',NULL,'bdae4dfd-cfde-4ea6-8f82-e4e22976e48b','cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 18:36:13.214725',0,NULL,NULL,NULL,NULL),('dcb98b32-07d1-486f-892b-7807d0f6bdd4','11111111-1111-1111-1111-111111111111','51b3c4e3-3a9c-4e5a-a5b7-cc9513a4bd90','1685c4e1-ec82-43cb-bbe7-8159e057fb91','DTX-000003','RCP-000005','interest',100.00,1100.00,'cash',NULL,'2026-08-28','2026-08-28',NULL,'59a4bd0f-bfe9-4439-9095-6e926981e685','cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 18:34:33.068333',0,NULL,NULL,NULL,NULL),('dd11435d-bc6b-4d5f-a0db-24b9693fe011','11111111-1111-1111-1111-111111111111','51b3c4e3-3a9c-4e5a-a5b7-cc9513a4bd90','1685c4e1-ec82-43cb-bbe7-8159e057fb91','DTX-000002','RCP-000004','collection',1000.00,1000.00,'cash',NULL,'2026-08-28','2026-08-28',NULL,'98a8ec6a-9358-4674-8541-b944b6bf0018','cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:49:04.010418',0,NULL,NULL,NULL,NULL),('e1b44997-02a2-478c-a117-a87814d49185','11111111-1111-1111-1111-111111111111','f252a252-2149-4776-bd33-59f788c280ee','614740ae-7c97-4498-9682-53129977163b','DTX-000001','RCP-000002','opening',1000.00,1000.00,'cash',NULL,'2026-08-26','2026-08-26','Opening deposit','609cfb04-6009-469a-92f9-fbd6280e8d89','00000000-0000-4000-8000-000000000001','2026-08-26 17:26:43.007108',0,NULL,NULL,NULL,NULL);
/*!40000 ALTER TABLE `deposit_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `expenses`
--

DROP TABLE IF EXISTS `expenses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `expenses` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `voucher_number` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expense_date` date NOT NULL,
  `account_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(18,2) NOT NULL,
  `payment_mode` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cash',
  `paid_to` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reference_no` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `remarks` text COLLATE utf8mb4_unicode_ci,
  `journal_entry_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_reversed` tinyint(1) NOT NULL DEFAULT '0',
  `reversal_of` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reversed_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reversed_at` datetime(6) DEFAULT NULL,
  `reversal_reason` text COLLATE utf8mb4_unicode_ci,
  `created_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_expenses_voucher` (`voucher_number`),
  KEY `ix_expenses_society` (`society_id`),
  KEY `ix_expenses_date` (`expense_date`),
  KEY `ix_expenses_account` (`account_id`),
  KEY `ix_expenses_journal` (`journal_entry_id`),
  KEY `ix_expenses_is_reversed` (`is_reversed`),
  KEY `fk_expenses_created_by` (`created_by`),
  CONSTRAINT `fk_expenses_account` FOREIGN KEY (`account_id`) REFERENCES `account_heads` (`id`),
  CONSTRAINT `fk_expenses_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_expenses_journal` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_expenses_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `expenses`
--

LOCK TABLES `expenses` WRITE;
/*!40000 ALTER TABLE `expenses` DISABLE KEYS */;
INSERT INTO `expenses` VALUES ('04e4591c-fb48-4a75-8c10-fe5c7342a4ad','11111111-1111-1111-1111-111111111111','EXP-0001','2026-10-09','16d4ea01-c3a6-11f1-b9a5-0a0027000014',450.00,'bank','City Stationers','INV-1092','Office registers and stationery','46ca7012-c0ea-4077-be7b-3093ceb801fa',1,NULL,'00000000-0000-4000-8000-000000000001','2026-10-09 11:29:41.830314','Entered duplicate bill by mistake','00000000-0000-4000-8000-000000000001','2026-10-09 11:29:41.747928','2026-10-09 11:29:41.830314');
/*!40000 ALTER TABLE `expenses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `journal_entries`
--

DROP TABLE IF EXISTS `journal_entries`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `journal_entries` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `voucher_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entry_date` date NOT NULL,
  `narration` text COLLATE utf8mb4_unicode_ci,
  `module` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'manual',
  `reference_id` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `created_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `is_reversal` tinyint(1) NOT NULL DEFAULT '0',
  `reversal_of` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_journal_entries_voucher` (`society_id`,`voucher_number`),
  KEY `ix_journal_entries_date` (`entry_date`),
  KEY `ix_journal_entries_module` (`module`),
  KEY `ix_journal_entries_reversal` (`reversal_of`),
  CONSTRAINT `fk_journal_entries_reversal` FOREIGN KEY (`reversal_of`) REFERENCES `journal_entries` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_journal_entries_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `journal_entries`
--

LOCK TABLES `journal_entries` WRITE;
/*!40000 ALTER TABLE `journal_entries` DISABLE KEYS */;
INSERT INTO `journal_entries` VALUES ('46ca7012-c0ea-4077-be7b-3093ceb801fa','11111111-1111-1111-1111-111111111111','JV/000008','2026-10-09','Office registers and stationery (Paid to: City Stationers)','expense','EXP-0001',450.00,'00000000-0000-4000-8000-000000000001','2026-10-09 11:29:41.701732',0,NULL),('4b18503c-bc79-46bd-b1a1-ea1e51372363','11111111-1111-1111-1111-111111111111','JV/000001','2026-08-26','Opening deposit','savings','STR/000001',500.00,'00000000-0000-4000-8000-000000000001','2026-08-26 17:26:16.487290',0,NULL),('59a4bd0f-bfe9-4439-9095-6e926981e685','11111111-1111-1111-1111-111111111111','JV/000006','2026-08-28','Deposit interest posting','deposits','DTX-000003',100.00,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 18:34:33.054685',0,NULL),('609cfb04-6009-469a-92f9-fbd6280e8d89','11111111-1111-1111-1111-111111111111','JV/000002','2026-08-26','Opening deposit','deposits','DTX-000001',1000.00,'00000000-0000-4000-8000-000000000001','2026-08-26 17:26:42.995498',0,NULL),('78efe85a-9613-44b5-b323-871b20981168','11111111-1111-1111-1111-111111111111','JV/000003','2026-08-28','Opening deposit','savings','STR/000002',10000.00,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:47:47.423745',0,NULL),('98a8ec6a-9358-4674-8541-b944b6bf0018','11111111-1111-1111-1111-111111111111','JV/000004','2026-08-28','Deposit collection','deposits','DTX-000002',1000.00,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:49:04.000883',0,NULL),('a873cbde-3590-49a2-9ea8-cc1a15b78d9f','11111111-1111-1111-1111-111111111111','JV/000005','2026-08-28','Loan disbursement LA/000003','loans','LA/000003',10000.00,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:52:02.562757',0,NULL),('a8f1302d-40d8-4e9b-a3ae-58ec8ed9c422','11111111-1111-1111-1111-111111111111','JV/000009','2026-10-09','Reversal of expense EXP-0001 — Entered duplicate bill by mistake','expense','EXP-0001',450.00,'00000000-0000-4000-8000-000000000001','2026-10-09 11:29:41.828134',1,'46ca7012-c0ea-4077-be7b-3093ceb801fa'),('bdae4dfd-cfde-4ea6-8f82-e4e22976e48b','11111111-1111-1111-1111-111111111111','JV/000007','2026-08-28','Deposit payout','deposits','DTX-000004',100.00,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 18:36:13.206896',0,NULL);
/*!40000 ALTER TABLE `journal_entries` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `journal_lines`
--

DROP TABLE IF EXISTS `journal_lines`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `journal_lines` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entry_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `account_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `debit` decimal(18,2) NOT NULL DEFAULT '0.00',
  `credit` decimal(18,2) NOT NULL DEFAULT '0.00',
  `narration` text COLLATE utf8mb4_unicode_ci,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `ix_journal_lines_entry` (`entry_id`),
  KEY `ix_journal_lines_account` (`account_id`),
  KEY `ix_journal_lines_member` (`member_id`),
  CONSTRAINT `fk_journal_lines_account` FOREIGN KEY (`account_id`) REFERENCES `account_heads` (`id`),
  CONSTRAINT `fk_journal_lines_entry` FOREIGN KEY (`entry_id`) REFERENCES `journal_entries` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_journal_lines_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `journal_lines`
--

LOCK TABLES `journal_lines` WRITE;
/*!40000 ALTER TABLE `journal_lines` DISABLE KEYS */;
INSERT INTO `journal_lines` VALUES ('08e353be-5509-48d2-a96c-7788d346bfb0','609cfb04-6009-469a-92f9-fbd6280e8d89','6220412c-e4e2-4b35-be92-c5abe529939e',NULL,1000.00,0.00,NULL,'2026-08-26 17:26:42.996283'),('1a8f09f1-cc43-4c79-baf4-90bfd31599eb','78efe85a-9613-44b5-b323-871b20981168','6220412c-e4e2-4b35-be92-c5abe529939e',NULL,10000.00,0.00,NULL,'2026-08-28 17:47:47.428238'),('26983ec5-c59c-4d3e-83ab-6cbc8dd1056e','4b18503c-bc79-46bd-b1a1-ea1e51372363','3d0cfef3-c52a-4b1c-9047-c86cd42ee1ba','614740ae-7c97-4498-9682-53129977163b',0.00,500.00,NULL,'2026-08-26 17:26:16.493474'),('5b24c12b-dc39-436b-bc92-b1e485b494c5','a8f1302d-40d8-4e9b-a3ae-58ec8ed9c422','16d4ea01-c3a6-11f1-b9a5-0a0027000014',NULL,0.00,450.00,'Reversal of expense EXP-0001 — Entered duplicate bill by mistake','2026-10-09 11:29:41.830031'),('60aa4bc9-8408-4cf9-a866-5595afe1764a','a873cbde-3590-49a2-9ea8-cc1a15b78d9f','6220412c-e4e2-4b35-be92-c5abe529939e',NULL,0.00,10000.00,NULL,'2026-08-28 17:52:02.563984'),('7674fe59-706f-46fc-aaaa-230600193030','609cfb04-6009-469a-92f9-fbd6280e8d89','1b223c8f-c2ec-4422-8a1c-ed4b2fa0e44d','614740ae-7c97-4498-9682-53129977163b',0.00,1000.00,NULL,'2026-08-26 17:26:43.002083'),('7d61dfbe-b7ad-42bd-9e95-3e06a64e7c7d','46ca7012-c0ea-4077-be7b-3093ceb801fa','4bb47235-37bb-41c4-abfd-cdb522842f14',NULL,0.00,450.00,'Paid to: City Stationers','2026-10-09 11:29:41.747560'),('88af1d92-ede1-4970-b12d-77cda9162b99','59a4bd0f-bfe9-4439-9095-6e926981e685','895a0bcb-0f98-4d25-9d51-06174054a16d',NULL,100.00,0.00,NULL,'2026-08-28 18:34:33.061728'),('a23a4261-02f4-42f7-bb53-d12efa890318','a873cbde-3590-49a2-9ea8-cc1a15b78d9f','44f31b6c-9c0d-413a-8415-5f59fb7de6a6','1685c4e1-ec82-43cb-bbe7-8159e057fb91',10000.00,0.00,NULL,'2026-08-28 17:52:02.563459'),('a3429d1e-905b-4b3c-8583-d89821c12c04','4b18503c-bc79-46bd-b1a1-ea1e51372363','6220412c-e4e2-4b35-be92-c5abe529939e',NULL,500.00,0.00,NULL,'2026-08-26 17:26:16.490446'),('abb7fc29-1422-44dd-8f06-9c2c0d561bcb','59a4bd0f-bfe9-4439-9095-6e926981e685','7aa3f1ff-7beb-427f-a142-d72490717561','1685c4e1-ec82-43cb-bbe7-8159e057fb91',0.00,100.00,NULL,'2026-08-28 18:34:33.067593'),('cf29fb60-b40c-427c-a663-0eaffcf57d8f','78efe85a-9613-44b5-b323-871b20981168','3d0cfef3-c52a-4b1c-9047-c86cd42ee1ba','1685c4e1-ec82-43cb-bbe7-8159e057fb91',0.00,10000.00,NULL,'2026-08-28 17:47:47.430135'),('d4b59f51-32cc-47c8-b0da-ef18dbf4109f','98a8ec6a-9358-4674-8541-b944b6bf0018','6220412c-e4e2-4b35-be92-c5abe529939e',NULL,1000.00,0.00,NULL,'2026-08-28 17:49:04.001642'),('d799a937-6837-4d34-82ad-84253c4f3421','46ca7012-c0ea-4077-be7b-3093ceb801fa','16d4ea01-c3a6-11f1-b9a5-0a0027000014',NULL,450.00,0.00,'Office registers and stationery','2026-10-09 11:29:41.746468'),('e1ab2f2d-9b53-4556-90ed-64048fa25df2','a8f1302d-40d8-4e9b-a3ae-58ec8ed9c422','4bb47235-37bb-41c4-abfd-cdb522842f14',NULL,450.00,0.00,'Reversal of expense EXP-0001 — Entered duplicate bill by mistake','2026-10-09 11:29:41.829533'),('f8944334-8a97-4bfc-84c1-9bc6949ef2f4','bdae4dfd-cfde-4ea6-8f82-e4e22976e48b','7aa3f1ff-7beb-427f-a142-d72490717561','1685c4e1-ec82-43cb-bbe7-8159e057fb91',100.00,0.00,NULL,'2026-08-28 18:36:13.208248'),('f9e6840b-d461-47c2-a11f-c3a0e2083eba','98a8ec6a-9358-4674-8541-b944b6bf0018','7aa3f1ff-7beb-427f-a142-d72490717561','1685c4e1-ec82-43cb-bbe7-8159e057fb91',0.00,1000.00,NULL,'2026-08-28 17:49:04.006497'),('fabfb4c7-05bc-4956-ba4f-d4c01d3a8e12','bdae4dfd-cfde-4ea6-8f82-e4e22976e48b','6220412c-e4e2-4b35-be92-c5abe529939e',NULL,0.00,100.00,NULL,'2026-08-28 18:36:13.210183');
/*!40000 ALTER TABLE `journal_lines` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `loan_applications`
--

DROP TABLE IF EXISTS `loan_applications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loan_applications` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `product_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `application_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `requested_amount` decimal(18,2) NOT NULL,
  `approved_amount` decimal(18,2) DEFAULT NULL,
  `tenure_months` int NOT NULL,
  `interest_rate` decimal(6,2) NOT NULL,
  `interest_method` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'flat',
  `purpose` text COLLATE utf8mb4_unicode_ci,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'submitted',
  `applied_date` date NOT NULL,
  `first_due_date` date DEFAULT NULL,
  `decided_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `decided_at` datetime(6) DEFAULT NULL,
  `decision_remarks` text COLLATE utf8mb4_unicode_ci,
  `created_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `disbursed_amount` decimal(18,2) DEFAULT NULL,
  `disbursed_date` date DEFAULT NULL,
  `disbursement_mode` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `disbursement_journal_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `disbursed_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `disbursed_at` datetime(6) DEFAULT NULL,
  `disbursement_remarks` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_loan_app_number` (`society_id`,`application_number`),
  KEY `ix_loan_app_member` (`member_id`),
  KEY `ix_loan_app_product` (`product_id`),
  KEY `ix_loan_app_status` (`status`),
  CONSTRAINT `fk_loan_app_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_loan_app_product` FOREIGN KEY (`product_id`) REFERENCES `loan_products` (`id`),
  CONSTRAINT `fk_loan_app_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loan_applications`
--

LOCK TABLES `loan_applications` WRITE;
/*!40000 ALTER TABLE `loan_applications` DISABLE KEYS */;
INSERT INTO `loan_applications` VALUES ('41e53ea1-669d-4a90-8915-6d8786204685','11111111-1111-1111-1111-111111111111','614740ae-7c97-4498-9682-53129977163b','77164f95-6590-4d90-9f10-69879e409f78','LA/000001',50000.00,NULL,12,12.00,'flat',NULL,'submitted','2026-08-26','2026-08-27',NULL,NULL,NULL,'00000000-0000-4000-8000-000000000001','2026-08-26 17:27:28.366362','2026-08-26 17:27:28.366362',NULL,NULL,NULL,NULL,NULL,NULL,NULL),('9b5e567b-8888-4629-860f-626e1c039975','11111111-1111-1111-1111-111111111111','1685c4e1-ec82-43cb-bbe7-8159e057fb91','3b17d472-f00f-4742-867f-341116f9ac29','LA/000003',9998.00,10000.00,24,14.00,'reducing',NULL,'disbursed','2026-08-28','2026-09-08','cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:51:57.981643',NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:51:34.663461','2026-08-28 17:52:02.564250',10000.00,'2026-08-28','cash','a873cbde-3590-49a2-9ea8-cc1a15b78d9f','cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:52:02.564250',NULL),('b3972826-c196-455c-a7c0-eee8ad40b908','11111111-1111-1111-1111-111111111111','614740ae-7c97-4498-9682-53129977163b','3b17d472-f00f-4742-867f-341116f9ac29','LA/000002',50000.00,50000.00,24,14.00,'reducing',NULL,'approved','2026-08-28','2026-09-28','cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:32:31.705587',NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:32:26.221511','2026-08-28 17:32:31.705587',NULL,NULL,NULL,NULL,NULL,NULL,NULL);
/*!40000 ALTER TABLE `loan_applications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `loan_documents`
--

DROP TABLE IF EXISTS `loan_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loan_documents` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `application_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `doc_type` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `party` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'borrower',
  `reference` varchar(190) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `file_path` text COLLATE utf8mb4_unicode_ci,
  `file_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_received` tinyint(1) NOT NULL DEFAULT '0',
  `remarks` text COLLATE utf8mb4_unicode_ci,
  `uploaded_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `ix_loan_document_app` (`application_id`),
  CONSTRAINT `fk_loan_document_app` FOREIGN KEY (`application_id`) REFERENCES `loan_applications` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loan_documents`
--

LOCK TABLES `loan_documents` WRITE;
/*!40000 ALTER TABLE `loan_documents` DISABLE KEYS */;
INSERT INTO `loan_documents` VALUES ('0cf6b267-996e-4cf9-8430-8481bc8d55be','b3972826-c196-455c-a7c0-eee8ad40b908','Loan application form','borrower',NULL,NULL,NULL,1,NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:32:26.223785'),('1d643c31-5fa4-41e2-9091-22614f514b98','9b5e567b-8888-4629-860f-626e1c039975','Aadhaar copy','borrower',NULL,NULL,NULL,1,NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:51:34.667130'),('1fd6ba12-b890-48cd-981b-b7597fe5834e','b3972826-c196-455c-a7c0-eee8ad40b908','Promissory note','borrower',NULL,NULL,NULL,0,NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:32:26.233074'),('3a70a25a-379a-4856-bb84-23b23d98335c','b3972826-c196-455c-a7c0-eee8ad40b908','Aadhaar copy','borrower',NULL,NULL,NULL,1,NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:32:26.226395'),('46ec1096-3f62-4b3c-9cb6-a528033da009','b3972826-c196-455c-a7c0-eee8ad40b908','Salary / income proof','borrower',NULL,NULL,NULL,1,NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:32:26.232617'),('5a34c3b9-10a0-4a09-ac2d-5bcffd9b4dfa','9b5e567b-8888-4629-860f-626e1c039975','Salary / income proof','borrower',NULL,NULL,NULL,1,NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:51:34.668120'),('82913fd0-a063-4a01-8fc9-f2c10f15fe1b','b3972826-c196-455c-a7c0-eee8ad40b908','PAN copy','borrower',NULL,NULL,NULL,0,NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:32:26.227302'),('8e1c491f-41d0-4d13-83c3-72566da0705e','41e53ea1-669d-4a90-8915-6d8786204685','Guarantor consent letter','guarantor',NULL,NULL,NULL,0,NULL,'00000000-0000-4000-8000-000000000001','2026-08-26 17:27:28.375323'),('8f666e23-13f5-4af4-8a68-c298b18e36b5','9b5e567b-8888-4629-860f-626e1c039975','Loan application form','borrower',NULL,NULL,NULL,1,NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:51:34.665187'),('9c3458ee-2f74-49fb-9d40-0e2608eb5877','41e53ea1-669d-4a90-8915-6d8786204685','Loan application form','borrower',NULL,NULL,NULL,1,NULL,'00000000-0000-4000-8000-000000000001','2026-08-26 17:27:28.368071'),('ab4ce71e-a0d7-4c2f-8737-370772dcc12e','9b5e567b-8888-4629-860f-626e1c039975','Promissory note','borrower',NULL,NULL,NULL,1,NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:51:34.672236'),('b4ddf998-d3a7-4ae2-9069-cc7a7bf29b53','41e53ea1-669d-4a90-8915-6d8786204685','Aadhaar copy','borrower',NULL,NULL,NULL,0,NULL,'00000000-0000-4000-8000-000000000001','2026-08-26 17:27:28.369400'),('b796c9e2-d729-4357-92f7-89e7f2504439','41e53ea1-669d-4a90-8915-6d8786204685','PAN copy','borrower',NULL,NULL,NULL,0,NULL,'00000000-0000-4000-8000-000000000001','2026-08-26 17:27:28.369919'),('baecae33-c460-4299-a575-3358f8008ba9','41e53ea1-669d-4a90-8915-6d8786204685','Salary / income proof','borrower',NULL,NULL,NULL,0,NULL,'00000000-0000-4000-8000-000000000001','2026-08-26 17:27:28.373935'),('caa5a2b1-b0fb-4160-9be7-c240721ef2f8','9b5e567b-8888-4629-860f-626e1c039975','Guarantor consent letter','guarantor',NULL,NULL,NULL,0,NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:51:34.672585'),('da484070-0fa5-4f53-a03d-f487a48f43f2','9b5e567b-8888-4629-860f-626e1c039975','PAN copy','borrower',NULL,NULL,NULL,1,NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:51:34.667631'),('e04a8a99-032b-4f44-9e58-1278cfaa1996','b3972826-c196-455c-a7c0-eee8ad40b908','Guarantor consent letter','guarantor',NULL,NULL,NULL,0,NULL,'cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:32:26.233505'),('ec655223-7b26-4274-942d-c346b82cc08f','41e53ea1-669d-4a90-8915-6d8786204685','Promissory note','borrower',NULL,NULL,NULL,0,NULL,'00000000-0000-4000-8000-000000000001','2026-08-26 17:27:28.374550');
/*!40000 ALTER TABLE `loan_documents` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `loan_guarantors`
--

DROP TABLE IF EXISTS `loan_guarantors`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loan_guarantors` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `application_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `full_name` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `relationship` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mobile` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` text COLLATE utf8mb4_unicode_ci,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `ix_loan_guarantor_app` (`application_id`),
  KEY `ix_loan_guarantor_member` (`member_id`),
  CONSTRAINT `fk_loan_guarantor_app` FOREIGN KEY (`application_id`) REFERENCES `loan_applications` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_loan_guarantor_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loan_guarantors`
--

LOCK TABLES `loan_guarantors` WRITE;
/*!40000 ALTER TABLE `loan_guarantors` DISABLE KEYS */;
/*!40000 ALTER TABLE `loan_guarantors` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `loan_products`
--

DROP TABLE IF EXISTS `loan_products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loan_products` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `code` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `interest_method` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'reducing',
  `interest_rate` decimal(6,3) NOT NULL DEFAULT '0.000',
  `max_amount` decimal(18,2) DEFAULT NULL,
  `max_tenure_months` int DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_loan_products_code` (`society_id`,`code`),
  CONSTRAINT `fk_loan_products_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loan_products`
--

LOCK TABLES `loan_products` WRITE;
/*!40000 ALTER TABLE `loan_products` DISABLE KEYS */;
INSERT INTO `loan_products` VALUES ('3b17d472-f00f-4742-867f-341116f9ac29','11111111-1111-1111-1111-111111111111','GL','General Loan','reducing',14.000,200000.00,36,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('47733b46-b51d-46b6-ba0a-9d2da280ec2e','11111111-1111-1111-1111-111111111111','BL','Business Loan','reducing',16.000,500000.00,60,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('77164f95-6590-4d90-9f10-69879e409f78','11111111-1111-1111-1111-111111111111','EL','Emergency Loan','flat',12.000,50000.00,12,1,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578');
/*!40000 ALTER TABLE `loan_products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `loan_repayments`
--

DROP TABLE IF EXISTS `loan_repayments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loan_repayments` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `application_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `schedule_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `receipt_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `txn_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(18,2) NOT NULL,
  `principal_component` decimal(18,2) NOT NULL DEFAULT '0.00',
  `interest_component` decimal(18,2) NOT NULL DEFAULT '0.00',
  `penalty_component` decimal(18,2) NOT NULL DEFAULT '0.00',
  `payment_mode` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cash',
  `txn_date` date NOT NULL,
  `narration` text COLLATE utf8mb4_unicode_ci,
  `journal_entry_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `is_reversed` tinyint(1) NOT NULL DEFAULT '0',
  `reversal_of` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reversed_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reversed_at` datetime(6) DEFAULT NULL,
  `reversal_reason` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_loan_repay_txn` (`society_id`,`txn_number`),
  UNIQUE KEY `uq_loan_repay_receipt` (`society_id`,`receipt_number`),
  KEY `ix_loan_repay_app` (`application_id`),
  KEY `ix_loan_repay_member` (`member_id`),
  KEY `ix_loan_repay_date` (`txn_date`),
  KEY `ix_loan_repay_schedule` (`schedule_id`),
  KEY `ix_loan_repay_reversal` (`reversal_of`),
  KEY `ix_loan_repay_journal` (`journal_entry_id`),
  CONSTRAINT `fk_loan_repay_app` FOREIGN KEY (`application_id`) REFERENCES `loan_applications` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_loan_repay_journal` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_loan_repay_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`),
  CONSTRAINT `fk_loan_repay_reversal` FOREIGN KEY (`reversal_of`) REFERENCES `loan_repayments` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_loan_repay_schedule` FOREIGN KEY (`schedule_id`) REFERENCES `loan_schedules` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_loan_repay_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loan_repayments`
--

LOCK TABLES `loan_repayments` WRITE;
/*!40000 ALTER TABLE `loan_repayments` DISABLE KEYS */;
/*!40000 ALTER TABLE `loan_repayments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `loan_schedules`
--

DROP TABLE IF EXISTS `loan_schedules`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loan_schedules` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `application_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `installment_no` int NOT NULL,
  `due_date` date NOT NULL,
  `principal` decimal(18,2) NOT NULL,
  `interest` decimal(18,2) NOT NULL,
  `total_due` decimal(18,2) NOT NULL,
  `outstanding` decimal(18,2) NOT NULL,
  `paid_amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_loan_schedule_installment` (`application_id`,`installment_no`),
  KEY `ix_loan_schedule_due` (`due_date`),
  KEY `ix_loan_schedule_status` (`status`),
  CONSTRAINT `fk_loan_schedule_app` FOREIGN KEY (`application_id`) REFERENCES `loan_applications` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loan_schedules`
--

LOCK TABLES `loan_schedules` WRITE;
/*!40000 ALTER TABLE `loan_schedules` DISABLE KEYS */;
INSERT INTO `loan_schedules` VALUES ('04756d7b-1f85-4904-b87a-c77dcf74b526','9b5e567b-8888-4629-860f-626e1c039975',8,'2027-04-08',416.67,82.64,499.31,6666.64,0.00,'pending','2026-08-28 17:51:57.993877'),('08568b0a-7425-4589-97c8-5b344cf5a4de','9b5e567b-8888-4629-860f-626e1c039975',14,'2027-10-08',416.67,53.47,470.14,4166.62,0.00,'pending','2026-08-28 17:51:57.995776'),('10e2016a-1fdf-4786-9684-972d54ec7c8b','9b5e567b-8888-4629-860f-626e1c039975',9,'2027-05-08',416.67,77.78,494.45,6249.97,0.00,'pending','2026-08-28 17:51:57.994185'),('11b656d5-e702-4f18-ae5c-45007a302648','b3972826-c196-455c-a7c0-eee8ad40b908',10,'2027-06-28',2083.33,364.58,2447.91,29166.70,0.00,'pending','2026-08-28 17:32:31.715193'),('1e90217c-e19d-4ab6-8f3a-a4d0a89922ea','b3972826-c196-455c-a7c0-eee8ad40b908',3,'2026-11-28',2083.33,534.72,2618.05,43750.01,0.00,'pending','2026-08-28 17:32:31.709664'),('1ed68cc1-cd21-4db3-a9cc-8dfab71df9c9','9b5e567b-8888-4629-860f-626e1c039975',21,'2028-05-08',416.67,19.44,436.11,1249.93,0.00,'pending','2026-08-28 17:51:57.997751'),('221bfc30-dbc4-4506-ade8-aa46e57d5b81','9b5e567b-8888-4629-860f-626e1c039975',1,'2026-09-08',416.67,116.67,533.34,9583.33,0.00,'pending','2026-08-28 17:51:57.987151'),('225645b1-c393-40ad-91b7-bff2b10abd49','9b5e567b-8888-4629-860f-626e1c039975',15,'2027-11-08',416.67,48.61,465.28,3749.95,0.00,'pending','2026-08-28 17:51:57.996064'),('22d119b5-c1fc-4835-85e0-74cbcc90e4dc','b3972826-c196-455c-a7c0-eee8ad40b908',2,'2026-10-28',2083.33,559.03,2642.36,45833.34,0.00,'pending','2026-08-28 17:32:31.709258'),('25c00397-2707-4cec-b621-96646d878261','9b5e567b-8888-4629-860f-626e1c039975',7,'2027-03-08',416.67,87.50,504.17,7083.31,0.00,'pending','2026-08-28 17:51:57.993584'),('2e8d9808-f74f-4b09-9fea-b7e329d30ba8','b3972826-c196-455c-a7c0-eee8ad40b908',14,'2027-10-28',2083.33,267.36,2350.69,20833.38,0.00,'pending','2026-08-28 17:32:31.716510'),('33fca6cc-c558-49b3-bca1-1cd1f7cdd918','9b5e567b-8888-4629-860f-626e1c039975',11,'2027-07-08',416.67,68.06,484.73,5416.63,0.00,'pending','2026-08-28 17:51:57.994797'),('45cc96c6-14da-4d70-a10e-e50ef945c923','b3972826-c196-455c-a7c0-eee8ad40b908',1,'2026-09-28',2083.33,583.33,2666.66,47916.67,0.00,'pending','2026-08-28 17:32:31.708295'),('47c768b2-b7c2-40fd-b732-60b9a78770c6','9b5e567b-8888-4629-860f-626e1c039975',5,'2027-01-08',416.67,97.22,513.89,7916.65,0.00,'pending','2026-08-28 17:51:57.989968'),('49a922e2-1169-48fc-993f-137aa6f79cd4','b3972826-c196-455c-a7c0-eee8ad40b908',6,'2027-02-28',2083.33,461.81,2545.14,37500.02,0.00,'pending','2026-08-28 17:32:31.713944'),('4c438396-2a86-48ed-8673-4018af0fd537','9b5e567b-8888-4629-860f-626e1c039975',17,'2028-01-08',416.67,38.89,455.56,2916.61,0.00,'pending','2026-08-28 17:51:57.996631'),('5c1decc7-88ed-499e-a14d-e020ed40986a','9b5e567b-8888-4629-860f-626e1c039975',6,'2027-02-08',416.67,92.36,509.03,7499.98,0.00,'pending','2026-08-28 17:51:57.993249'),('5d06d6bb-4d17-4b02-93e4-aa487e2faee3','9b5e567b-8888-4629-860f-626e1c039975',20,'2028-04-08',416.67,24.30,440.97,1666.60,0.00,'pending','2026-08-28 17:51:57.997466'),('66394337-cc1f-4a7a-92be-7cf27dd891f8','b3972826-c196-455c-a7c0-eee8ad40b908',21,'2028-05-28',2083.33,97.22,2180.55,6250.07,0.00,'pending','2026-08-28 17:32:31.719263'),('69b6c1cf-7eaa-411a-a11b-303fc665b38e','b3972826-c196-455c-a7c0-eee8ad40b908',22,'2028-06-28',2083.33,72.92,2156.25,4166.74,0.00,'pending','2026-08-28 17:32:31.719606'),('6e9a7e04-2acd-47da-be59-e876e9e83d88','9b5e567b-8888-4629-860f-626e1c039975',22,'2028-06-08',416.67,14.58,431.25,833.26,0.00,'pending','2026-08-28 17:51:57.998028'),('7a00baf6-476e-4f34-94c2-f8173cc53fcf','b3972826-c196-455c-a7c0-eee8ad40b908',15,'2027-11-28',2083.33,243.06,2326.39,18750.05,0.00,'pending','2026-08-28 17:32:31.716803'),('85288ba4-59a5-4036-bbe9-14df51aa2dd4','b3972826-c196-455c-a7c0-eee8ad40b908',16,'2027-12-28',2083.33,218.75,2302.08,16666.72,0.00,'pending','2026-08-28 17:32:31.717141'),('857f3b52-1bc8-4df8-b366-0ac9719dd7a1','b3972826-c196-455c-a7c0-eee8ad40b908',23,'2028-07-28',2083.33,48.61,2131.94,2083.41,0.00,'pending','2026-08-28 17:32:31.719932'),('898f197d-fd88-467f-b001-bc7f90fab8c2','b3972826-c196-455c-a7c0-eee8ad40b908',4,'2026-12-28',2083.33,510.42,2593.75,41666.68,0.00,'pending','2026-08-28 17:32:31.710036'),('8ba5a166-b1a6-4ec5-a35f-db8997219ad4','b3972826-c196-455c-a7c0-eee8ad40b908',12,'2027-08-28',2083.33,315.97,2399.30,25000.04,0.00,'pending','2026-08-28 17:32:31.715798'),('8bb9273b-5fc0-4701-b09e-e2a2020107c5','b3972826-c196-455c-a7c0-eee8ad40b908',8,'2027-04-28',2083.33,413.19,2496.52,33333.36,0.00,'pending','2026-08-28 17:32:31.714566'),('8f642057-0089-4140-b8fe-ab652f94391c','9b5e567b-8888-4629-860f-626e1c039975',24,'2028-08-08',416.59,4.86,421.45,0.00,0.00,'pending','2026-08-28 17:51:57.998583'),('94ce485d-3dd7-4734-864d-bbda20aeeabc','9b5e567b-8888-4629-860f-626e1c039975',19,'2028-03-08',416.67,29.17,445.84,2083.27,0.00,'pending','2026-08-28 17:51:57.997187'),('9b0c4b50-7e05-4712-8a83-6ef236423337','9b5e567b-8888-4629-860f-626e1c039975',4,'2026-12-08',416.67,102.08,518.75,8333.32,0.00,'pending','2026-08-28 17:51:57.989428'),('9fea38f4-5c47-4fed-b108-a828bbc69579','b3972826-c196-455c-a7c0-eee8ad40b908',9,'2027-05-28',2083.33,388.89,2472.22,31250.03,0.00,'pending','2026-08-28 17:32:31.714892'),('a22f674d-b30c-4f7f-875c-ecb658eaf84a','9b5e567b-8888-4629-860f-626e1c039975',12,'2027-08-08',416.67,63.19,479.86,4999.96,0.00,'pending','2026-08-28 17:51:57.995132'),('a553dc19-b0ea-4e97-9602-2e637cc10670','b3972826-c196-455c-a7c0-eee8ad40b908',11,'2027-07-28',2083.33,340.28,2423.61,27083.37,0.00,'pending','2026-08-28 17:32:31.715472'),('acd5f29e-3f23-498f-906f-af21ff48a8ca','9b5e567b-8888-4629-860f-626e1c039975',10,'2027-06-08',416.67,72.92,489.59,5833.30,0.00,'pending','2026-08-28 17:51:57.994502'),('add44375-2601-4c0d-85fd-8f56f36dab8d','b3972826-c196-455c-a7c0-eee8ad40b908',24,'2028-08-28',2083.41,24.31,2107.72,0.00,0.00,'pending','2026-08-28 17:32:31.720233'),('b2d3a2d3-a5d8-443f-9746-251cad98f697','b3972826-c196-455c-a7c0-eee8ad40b908',5,'2027-01-28',2083.33,486.11,2569.44,39583.35,0.00,'pending','2026-08-28 17:32:31.713602'),('b7b1214b-51c8-4661-a85e-97dfc39b5de1','b3972826-c196-455c-a7c0-eee8ad40b908',13,'2027-09-28',2083.33,291.67,2375.00,22916.71,0.00,'pending','2026-08-28 17:32:31.716161'),('bbe2ece2-f8a9-4ca4-a708-98706f738838','9b5e567b-8888-4629-860f-626e1c039975',3,'2026-11-08',416.67,106.94,523.61,8749.99,0.00,'pending','2026-08-28 17:51:57.988861'),('bee342ee-04c0-482a-b4d7-ac64a712e23e','b3972826-c196-455c-a7c0-eee8ad40b908',19,'2028-03-28',2083.33,145.83,2229.16,10416.73,0.00,'pending','2026-08-28 17:32:31.718422'),('d2a327fb-6195-4b01-96f6-735926d2023d','9b5e567b-8888-4629-860f-626e1c039975',18,'2028-02-08',416.67,34.03,450.70,2499.94,0.00,'pending','2026-08-28 17:51:57.996909'),('d9095014-cc0d-4bef-9447-565b4da86779','9b5e567b-8888-4629-860f-626e1c039975',16,'2027-12-08',416.67,43.75,460.42,3333.28,0.00,'pending','2026-08-28 17:51:57.996346'),('d9f5b273-b77c-4203-bc57-c4347c24822b','b3972826-c196-455c-a7c0-eee8ad40b908',18,'2028-02-28',2083.33,170.14,2253.47,12500.06,0.00,'pending','2026-08-28 17:32:31.718002'),('dac6c6e0-d963-4a23-bd02-41740d63bf8e','b3972826-c196-455c-a7c0-eee8ad40b908',17,'2028-01-28',2083.33,194.45,2277.78,14583.39,0.00,'pending','2026-08-28 17:32:31.717636'),('ea1912b4-e92c-495a-be34-3ac12ae0a597','b3972826-c196-455c-a7c0-eee8ad40b908',7,'2027-03-28',2083.33,437.50,2520.83,35416.69,0.00,'pending','2026-08-28 17:32:31.714256'),('f62757b4-0721-4a88-be07-34be1349db0f','9b5e567b-8888-4629-860f-626e1c039975',2,'2026-10-08',416.67,111.81,528.48,9166.66,0.00,'pending','2026-08-28 17:51:57.988228'),('f662bf97-edbe-4047-a3ac-a00e816bbb52','9b5e567b-8888-4629-860f-626e1c039975',23,'2028-07-08',416.67,9.72,426.39,416.59,0.00,'pending','2026-08-28 17:51:57.998303'),('fce81034-984c-4612-bf58-8892b2b6b25e','b3972826-c196-455c-a7c0-eee8ad40b908',20,'2028-04-28',2083.33,121.53,2204.86,8333.40,0.00,'pending','2026-08-28 17:32:31.718842'),('ff78f421-21a9-4549-bb5b-2e87cec7d189','9b5e567b-8888-4629-860f-626e1c039975',13,'2027-09-08',416.67,58.33,475.00,4583.29,0.00,'pending','2026-08-28 17:51:57.995469');
/*!40000 ALTER TABLE `loan_schedules` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `member_documents`
--

DROP TABLE IF EXISTS `member_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `member_documents` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `doc_type` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_path` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `uploaded_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `ix_member_documents_member` (`member_id`),
  CONSTRAINT `fk_member_documents_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `member_documents`
--

LOCK TABLES `member_documents` WRITE;
/*!40000 ALTER TABLE `member_documents` DISABLE KEYS */;
/*!40000 ALTER TABLE `member_documents` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `member_kyc`
--

DROP TABLE IF EXISTS `member_kyc`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `member_kyc` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `aadhaar_number` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `pan_number` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `voter_id` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `other_id_type` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `other_id_number` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `identity_proof_url` text COLLATE utf8mb4_unicode_ci,
  `address_proof_url` text COLLATE utf8mb4_unicode_ci,
  `kyc_status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `verified_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `verified_at` datetime(6) DEFAULT NULL,
  `remarks` text COLLATE utf8mb4_unicode_ci,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_member_kyc_member` (`member_id`),
  UNIQUE KEY `uq_member_kyc_aadhaar` (`aadhaar_number`),
  KEY `ix_member_kyc_status` (`kyc_status`),
  CONSTRAINT `fk_member_kyc_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `member_kyc`
--

LOCK TABLES `member_kyc` WRITE;
/*!40000 ALTER TABLE `member_kyc` DISABLE KEYS */;
INSERT INTO `member_kyc` VALUES ('6e26d803-83bd-4e69-a07d-04db7b5d8c81','1685c4e1-ec82-43cb-bbe7-8159e057fb91','556612417231',NULL,NULL,NULL,NULL,NULL,NULL,'verified','cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 12:17:22.715000',NULL,'2026-08-28 17:46:03.641354','2026-08-28 17:47:22.715958'),('e23ef375-c9dd-4f98-ba8b-73d2aef2a653','614740ae-7c97-4498-9682-53129977163b','',NULL,NULL,NULL,NULL,NULL,NULL,'verified','cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 12:13:13.130000',NULL,'2026-08-26 17:25:43.598270','2026-08-28 17:43:13.130962');
/*!40000 ALTER TABLE `member_kyc` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `member_nominees`
--

DROP TABLE IF EXISTS `member_nominees`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `member_nominees` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `full_name` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `relationship` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `date_of_birth` date DEFAULT NULL,
  `address` text COLLATE utf8mb4_unicode_ci,
  `mobile` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `share_percent` decimal(5,2) NOT NULL DEFAULT '100.00',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `ix_member_nominees_member` (`member_id`),
  CONSTRAINT `fk_member_nominees_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `member_nominees`
--

LOCK TABLES `member_nominees` WRITE;
/*!40000 ALTER TABLE `member_nominees` DISABLE KEYS */;
/*!40000 ALTER TABLE `member_nominees` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `member_password_resets`
--

DROP TABLE IF EXISTS `member_password_resets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `member_password_resets` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `note` text COLLATE utf8mb4_unicode_ci,
  `handled_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `handled_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `ix_mpr_member` (`member_id`),
  KEY `ix_mpr_status` (`status`),
  CONSTRAINT `fk_mpr_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `member_password_resets`
--

LOCK TABLES `member_password_resets` WRITE;
/*!40000 ALTER TABLE `member_password_resets` DISABLE KEYS */;
INSERT INTO `member_password_resets` VALUES ('e0ee55af-3ac9-4288-a7f6-95d5335fff3f','614740ae-7c97-4498-9682-53129977163b','pending',NULL,NULL,NULL,'2026-08-28 17:39:02.436147');
/*!40000 ALTER TABLE `member_password_resets` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `members`
--

DROP TABLE IF EXISTS `members`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `members` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `branch_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `member_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `full_name` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `guardian_name` varchar(190) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `date_of_birth` date DEFAULT NULL,
  `gender` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'male',
  `mobile` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(190) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` text COLLATE utf8mb4_unicode_ci,
  `city` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `district` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `state` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pincode` varchar(12) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `occupation` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `joined_date` date NOT NULL,
  `photo_url` text COLLATE utf8mb4_unicode_ci,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `must_change_password` tinyint(1) NOT NULL DEFAULT '0',
  `portal_failed_attempts` int NOT NULL DEFAULT '0',
  `portal_locked_until` datetime(6) DEFAULT NULL,
  `last_portal_login_at` datetime(6) DEFAULT NULL,
  `remarks` text COLLATE utf8mb4_unicode_ci,
  `created_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `deleted_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_members_society_number` (`society_id`,`member_number`),
  UNIQUE KEY `uq_members_mobile` (`mobile`),
  KEY `ix_members_status` (`status`),
  KEY `ix_members_full_name` (`full_name`),
  KEY `ix_members_mobile` (`mobile`),
  KEY `ix_members_branch` (`branch_id`),
  CONSTRAINT `fk_members_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_members_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `members`
--

LOCK TABLES `members` WRITE;
/*!40000 ALTER TABLE `members` DISABLE KEYS */;
INSERT INTO `members` VALUES ('1685c4e1-ec82-43cb-bbe7-8159e057fb91','11111111-1111-1111-1111-111111111111',NULL,'MEM-000017','afnan ahmed','abdul nyeem','2004-12-22','male','7993805314','salehmohiuddin0786@gmail.com','adilabad','hyd','adilabad','Telangana','504001','student ','active','2026-08-28',NULL,'$2a$10$TGUDzJOCTBUdj8qOQlZeL.NfOVrECOnaxz5FF6GqB8otKUsZm50FC',0,0,NULL,'2026-08-28 18:35:29.824402',NULL,'cf376f33-9755-42f2-8280-f50a077f248a',NULL,'2026-08-28 17:46:03.637913','2026-08-28 18:35:29.824402'),('614740ae-7c97-4498-9682-53129977163b','11111111-1111-1111-1111-111111111111',NULL,'MEM-000016','saleh mohiuddin','Mohammed Khalid Mohiuddin','2005-05-23','male','7997162074','salehmohiuddin0786@gmail.com','adilabad\nSapthagiri Nagar Colony, Rethibowli, Gudimalkapur','hyd','adb','Telangana','504001','student','active','2026-08-26',NULL,NULL,0,0,NULL,NULL,NULL,'00000000-0000-4000-8000-000000000001',NULL,'2026-08-26 17:25:43.596798','2026-08-26 17:25:43.596798');
/*!40000 ALTER TABLE `members` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `numbering_series`
--

DROP TABLE IF EXISTS `numbering_series`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `numbering_series` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `series_key` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `label` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `prefix` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `next_number` bigint NOT NULL DEFAULT '1',
  `padding` int NOT NULL DEFAULT '6',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_numbering_series` (`society_id`,`series_key`),
  CONSTRAINT `fk_numbering_series_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `numbering_series`
--

LOCK TABLES `numbering_series` WRITE;
/*!40000 ALTER TABLE `numbering_series` DISABLE KEYS */;
INSERT INTO `numbering_series` VALUES ('0ffa5bfc-4bdd-4f6c-bd97-122a9ea436e6','11111111-1111-1111-1111-111111111111','share','Share Account','SHR/',1,6,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('103958f2-80a5-4d5a-ad2e-f004874c647b','11111111-1111-1111-1111-111111111111','share_txn','Share Transaction','STX/',1,6,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('16cf9682-c3a6-11f1-b9a5-0a0027000014','11111111-1111-1111-1111-111111111111','expense','Expense Voucher','EXP-',2,4,'2026-10-09 11:25:53.823549','2026-10-09 11:29:41.699516'),('181c841b-4f95-4c83-9248-6eb21df201e0','11111111-1111-1111-1111-111111111111','collection_batch','Collection Batches','COL-',1,6,'2026-08-26 08:20:04.039458','2026-08-26 08:20:04.039458'),('20c21e56-44f8-414d-bc51-5d6bae84aebc','11111111-1111-1111-1111-111111111111','deposit_txn','Deposit Transactions','DTX-',5,6,'2026-08-26 08:20:04.039458','2026-08-28 18:36:13.203040'),('2fbeb804-2476-4939-99bf-e7998d0466a8','11111111-1111-1111-1111-111111111111','loan_repayment','Loan Repayments','LRC-',1,6,'2026-08-26 08:20:04.039458','2026-08-26 08:20:04.039458'),('4346aaba-8a24-48f9-bac1-9bd56f81cd6f','11111111-1111-1111-1111-111111111111','member','Member Number','MEM-',18,6,'2026-08-26 05:19:37.262873','2026-08-28 17:46:03.553128'),('70a7bd3d-8a82-48bf-aa56-d4562b0d12a7','11111111-1111-1111-1111-111111111111','loan_app','Loan Application','LA/',4,6,'2026-08-26 07:22:43.288578','2026-08-28 17:51:34.662532'),('739b7cf7-aa30-4e64-baf6-b4339429955a','11111111-1111-1111-1111-111111111111','recurring_deposit','Recurring Deposit Accounts','RD-',2,6,'2026-08-26 08:20:04.039458','2026-08-28 17:48:14.159436'),('85c274f0-b2bb-468b-9d86-c0e29e498f98','11111111-1111-1111-1111-111111111111','deposit','Deposit Account Number','DP-',1,6,'2026-08-26 05:19:37.262873','2026-08-26 07:17:12.826025'),('93bc7727-318b-4a11-8617-a708718704cf','11111111-1111-1111-1111-111111111111','daily_deposit','Daily Deposit Accounts','DD-',1,6,'2026-08-26 08:20:04.039458','2026-08-26 08:20:04.039458'),('97184f05-eb6f-440d-ba73-91a35566abec','11111111-1111-1111-1111-111111111111','savings_txn','Savings Transaction','STR/',3,6,'2026-08-26 07:22:43.288578','2026-08-28 17:47:47.422091'),('9c1aa491-b33d-4c51-909a-5c6e6e108e72','11111111-1111-1111-1111-111111111111','receipt','Receipt Number','RCP-',7,6,'2026-08-26 05:19:37.262873','2026-08-28 18:36:13.204858'),('d1c037d4-c159-42fe-a379-760b375c1fb4','11111111-1111-1111-1111-111111111111','certificate','Share Certificate','CERT/',1,6,'2026-08-26 07:22:43.288578','2026-08-26 07:22:43.288578'),('d3efe0b3-4096-4930-a980-9952e5db4e50','11111111-1111-1111-1111-111111111111','loan','Loan Account Number','LN-',1,6,'2026-08-26 05:19:37.262873','2026-08-26 05:19:37.262873'),('e446f2d5-e6b3-42b3-930f-5bec9c5218c7','11111111-1111-1111-1111-111111111111','fixed_deposit','Fixed Deposit Accounts','FD-',2,6,'2026-08-26 08:20:04.039458','2026-08-26 17:26:42.986702'),('fe170491-cb63-45d2-b632-50d222159cae','11111111-1111-1111-1111-111111111111','savings','Savings Account Number','SB-',3,6,'2026-08-26 05:19:37.262873','2026-08-28 17:47:47.418572'),('fff1f29f-7b85-4a02-8f0e-b3b99e2d28bf','11111111-1111-1111-1111-111111111111','journal','Journal Voucher','JV/',11,6,'2026-08-26 07:22:43.288578','2026-10-09 11:36:34.462835');
/*!40000 ALTER TABLE `numbering_series` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `permissions`
--

DROP TABLE IF EXISTS `permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `permissions` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `module` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `action` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_permissions_module_action` (`module`,`action`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `permissions`
--

LOCK TABLES `permissions` WRITE;
/*!40000 ALTER TABLE `permissions` DISABLE KEYS */;
INSERT INTO `permissions` VALUES ('01130785-96e7-453e-b21a-d30ba8bbb1d7','reports','delete','2026-08-26 05:19:37.262873'),('01ab844a-68eb-407f-97d0-3485bfc6c3d1','accounting','approve','2026-08-26 05:19:37.262873'),('029e009c-ddf3-4d33-8d9b-e9aa32d2eaf8','savings','delete','2026-08-26 05:19:37.262873'),('088ee251-c3e9-4e88-8921-090772e9265a','members','manage','2026-08-26 05:19:37.262873'),('09629827-9ee6-44c4-9915-dc69ee9a5261','share_capital','delete','2026-08-26 05:19:37.262873'),('0a1124a5-50c5-45c6-8ca1-0acb04187c04','nominees','manage','2026-08-26 05:19:37.262873'),('0ab1cd73-feca-4ce1-b29f-4336f8346668','dashboard','create','2026-08-26 05:19:37.262873'),('0c6eed18-ba1d-4cf5-9adf-efa15433ca2c','dashboard','export','2026-08-26 05:19:37.262873'),('0dbecbd2-5993-4733-8167-f0fc664c6270','kyc','edit','2026-08-26 05:19:37.262873'),('0e880c3a-b7f8-4014-8788-72aec2ce828e','members','export','2026-08-26 05:19:37.262873'),('0f15db56-df7c-4db1-9d33-61840aea5bba','backup','create','2026-08-26 05:19:37.262873'),('13f2d1c4-41db-4663-8e5f-23db9226db7a','members','create','2026-08-26 05:19:37.262873'),('16e0544b-c3a6-11f1-b9a5-0a0027000014','expenses','view','2026-10-09 11:25:54.052558'),('16e6198c-c3a6-11f1-b9a5-0a0027000014','expenses','create','2026-10-09 11:25:54.135812'),('16e9ea68-c3a6-11f1-b9a5-0a0027000014','expenses','manage','2026-10-09 11:25:54.160720'),('16ec8e72-c3a6-11f1-b9a5-0a0027000014','expenses','reverse','2026-10-09 11:25:54.177466'),('16f0307c-c3a6-11f1-b9a5-0a0027000014','expenses','export','2026-10-09 11:25:54.201972'),('16f2dee2-c3a6-11f1-b9a5-0a0027000014','expenses','print','2026-10-09 11:25:54.219109'),('17078624-7300-4bf6-b648-1df9d78f3a3e','permissions','print','2026-08-26 05:19:37.262873'),('175250f1-7949-4938-857a-ffb93aeef420','roles','approve','2026-08-26 05:19:37.262873'),('1afe1a89-71d3-4a18-8278-8b2b754ece3b','society','edit','2026-08-26 05:19:37.262873'),('1e12eb15-65dd-44fc-a317-54843565577a','dashboard','print','2026-08-26 05:19:37.262873'),('1fba2cf9-a155-40cb-96fa-3ed454b48f57','reports','create','2026-08-26 05:19:37.262873'),('1fef4626-8603-45d1-a3dd-606f05024cfe','collections','export','2026-08-26 05:19:37.262873'),('2117afbe-ea98-4281-9171-32cfec234eea','audit','reject','2026-08-26 05:19:37.262873'),('22ca34fe-d979-41dc-a22c-a0cca05852d8','accounting','manage','2026-08-26 05:19:37.262873'),('233152af-f062-47c6-b311-b1f4cb918352','users','view','2026-08-26 05:19:37.262873'),('25d4e32e-86bc-442f-a472-d84cf0d06069','kyc','manage','2026-08-26 05:19:37.262873'),('2c6a4c50-20af-423b-a8d7-d3d7c8ffe334','settings','reject','2026-08-26 05:19:37.262873'),('2cab6c4f-b3a1-43f7-92e0-ba3c1b7ba791','nominees','create','2026-08-26 05:19:37.262873'),('2ef7af2a-cec4-44a2-8ede-0ddd927e7922','reports','print','2026-08-26 05:19:37.262873'),('2f89568b-0d4c-4981-8959-3d3ef34021ba','kyc','view','2026-08-26 05:19:37.262873'),('314f119a-ad3e-46aa-bdd5-59589160ba50','accounting','print','2026-08-26 05:19:37.262873'),('3262cfb3-8797-4876-aa58-67d209604664','reports','reject','2026-08-26 05:19:37.262873'),('3397f1b4-9e5b-4610-a133-7cab3385b18a','savings','create','2026-08-26 05:19:37.262873'),('3495b4cd-62b2-44b6-910a-6c4e4afcbb27','audit','view','2026-08-26 05:19:37.262873'),('362ad0e8-9b46-4580-95d0-eed7eec2cd5f','nominees','edit','2026-08-26 05:19:37.262873'),('392e3b94-93b9-4492-9856-f111498e542e','permissions','approve','2026-08-26 05:19:37.262873'),('3bee3ed4-d5c2-42e6-b1d9-f35b2704e446','permissions','delete','2026-08-26 05:19:37.262873'),('3c2e76b1-1782-4814-ae7b-43ca6ac77192','settings','export','2026-08-26 05:19:37.262873'),('3d4a1653-7f6e-450f-b029-ab4454f1ef68','audit','edit','2026-08-26 05:19:37.262873'),('3dfd0c54-084a-4438-8eec-76cf14d8caf9','deposits','export','2026-08-26 05:19:37.262873'),('3f0160ec-0cb0-471d-9383-86ac80aa3748','roles','manage','2026-08-26 05:19:37.262873'),('40001dbc-16ac-433c-b4d9-57a39eda7d66','deposits','delete','2026-08-26 05:19:37.262873'),('403c7447-e3be-4768-8df2-c387842bfb21','roles','reject','2026-08-26 05:19:37.262873'),('4083d126-bba2-420e-9fe5-41894922b3b4','savings','manage','2026-08-26 05:19:37.262873'),('45f18315-e319-47ee-b95f-a3d7101e6198','savings','view','2026-08-26 05:19:37.262873'),('467da8dc-3ca1-4185-9fcc-5fe3cf41ba7d','users','reject','2026-08-26 05:19:37.262873'),('472bef7c-2b54-438f-8b7a-253d1a6dab88','members','reject','2026-08-26 05:19:37.262873'),('478e50da-d958-4145-960e-e16a8dcdf8d2','reports','export','2026-08-26 05:19:37.262873'),('4842de59-1fe3-4229-8a25-362464c9e636','deposits','print','2026-08-26 05:19:37.262873'),('49ba95f5-66f1-4ef0-9096-34841f2c808d','deposits','reject','2026-08-26 05:19:37.262873'),('4ac4fc11-8724-4686-a8b7-0b70dfb81abd','backup','reject','2026-08-26 05:19:37.262873'),('4d1e9ae8-a428-45a9-8bad-dab7080f535d','audit','create','2026-08-26 05:19:37.262873'),('4dfcf8a2-bf09-4eaa-a511-6029fa08083b','savings','approve','2026-08-26 05:19:37.262873'),('4fc022bc-a2d4-11f1-b075-c8f750589170','loans','disburse','2026-08-28 17:03:37.992733'),('4fc274e9-a2d4-11f1-b075-c8f750589170','members','reset_password','2026-08-28 17:03:38.010384'),('502b841d-e126-4fcc-8238-9cb2686872de','kyc','print','2026-08-26 05:19:37.262873'),('53790226-73dc-4c83-9465-e29e31587506','loans','delete','2026-08-26 05:19:37.262873'),('53e55b31-963c-492d-8db8-1c1070cb36a9','members','view','2026-08-26 05:19:37.262873'),('54fe97de-ff19-4c9c-8641-fab4212b9afc','settings','approve','2026-08-26 05:19:37.262873'),('57c76405-50f1-4004-998e-a0861f25ded6','deposits','view','2026-08-26 05:19:37.262873'),('58c29054-9b31-44ae-bd59-70b030bf3e2d','share_capital','export','2026-08-26 05:19:37.262873'),('5a8b129a-9a4b-4dc3-a408-94b06d1544a8','savings','edit','2026-08-26 05:19:37.262873'),('5a938368-43b1-4af1-8663-d142ed3090bc','audit','manage','2026-08-26 05:19:37.262873'),('5b889d51-dbc4-41ad-867b-78f1b828ffaf','society','export','2026-08-26 05:19:37.262873'),('5d74e39d-3dd8-46fc-a4c4-58cbde4fa31c','deposits','manage','2026-08-26 05:19:37.262873'),('5dab83b1-ccda-4dac-8eef-f80b613c4cc3','kyc','reject','2026-08-26 05:19:37.262873'),('6134d6c4-fc44-4e58-9472-0bf30b52d744','permissions','manage','2026-08-26 05:19:37.262873'),('660d4def-e982-468d-8bbb-02549d5c3b69','dashboard','approve','2026-08-26 05:19:37.262873'),('6629b91e-e327-4c69-8179-f3ce6bddfe01','roles','print','2026-08-26 05:19:37.262873'),('68680eab-afda-4633-a464-d762235ad356','backup','approve','2026-08-26 05:19:37.262873'),('6bcf57bf-c755-491a-a420-151ef18e55d7','permissions','view','2026-08-26 05:19:37.262873'),('6c1b9258-a72d-41c6-912e-94cd672bdcb0','settings','create','2026-08-26 05:19:37.262873'),('6c25a34d-d4df-4665-8135-c58cf3034464','reports','manage','2026-08-26 05:19:37.262873'),('6d1eb1eb-2e79-4143-b9ae-a0254a45d684','settings','print','2026-08-26 05:19:37.262873'),('6e9d801d-ca79-4835-a628-97ccd19d1398','savings','print','2026-08-26 05:19:37.262873'),('6fe89fd1-6e33-4c83-9816-be2e4f34d695','backup','edit','2026-08-26 05:19:37.262873'),('6ff9cae8-8509-4b0d-ab97-44882d9f8e98','share_capital','manage','2026-08-26 05:19:37.262873'),('713fc57e-6614-4fae-b53e-e70291c27b7a','dashboard','reject','2026-08-26 05:19:37.262873'),('7155a50f-7112-4b4b-9f6a-4a093c08d9fd','reports','edit','2026-08-26 05:19:37.262873'),('722f2dbc-0940-4c66-baa9-5b9b820b803c','roles','export','2026-08-26 05:19:37.262873'),('7473c7b1-d2d5-4516-959f-3fc152e328f6','backup','manage','2026-08-26 05:19:37.262873'),('767e36e4-03e3-4616-aedb-465cc06efdeb','collections','manage','2026-08-26 05:19:37.262873'),('76a67e79-a812-46c3-8daa-1bf1cf587c80','kyc','export','2026-08-26 05:19:37.262873'),('77db1609-c8cd-4eec-a26e-5f1c0cc488b3','members','delete','2026-08-26 05:19:37.262873'),('78fa81c8-8f67-4099-bd68-c0b6616dffd4','loans','export','2026-08-26 05:19:37.262873'),('7b27ef10-20a5-45d6-9e69-ef2b3df41027','collections','create','2026-08-26 05:19:37.262873'),('7c84f92e-cfa1-476d-9139-ded7d37f514d','loans','reject','2026-08-26 05:19:37.262873'),('7cc189fb-f8c8-43fd-9e50-ab352027ec1e','share_capital','approve','2026-08-26 05:19:37.262873'),('7da16b7e-d5e0-40c0-9e4e-3ac205056735','roles','create','2026-08-26 05:19:37.262873'),('7dca197b-be2f-425f-b989-61c63c83b102','permissions','edit','2026-08-26 05:19:37.262873'),('7dffcda2-767a-43f1-9ae2-b81ec25e4be0','society','reject','2026-08-26 05:19:37.262873'),('80937b57-0214-44d9-915b-5a8d9bb3ed65','loans','edit','2026-08-26 05:19:37.262873'),('80f4adee-c30d-466d-8831-c89a963858e7','savings','export','2026-08-26 05:19:37.262873'),('818bbb56-87f9-4091-8ce8-a92c0b925d82','share_capital','print','2026-08-26 05:19:37.262873'),('822af14e-62b9-4c94-8004-c111979cb4c1','settings','view','2026-08-26 05:19:37.262873'),('8347ee50-7239-43b0-82af-2d3e824c4136','users','export','2026-08-26 05:19:37.262873'),('840f3aee-de90-4536-8c59-fdd930987536','deposits','create','2026-08-26 05:19:37.262873'),('87f67e8d-4d16-4f31-953c-93de50650c30','reports','view','2026-08-26 05:19:37.262873'),('89681be8-ff24-431c-83cb-32ccd1556985','roles','edit','2026-08-26 05:19:37.262873'),('8b0e93d4-d73f-4129-a43d-d27fd98b3c14','share_capital','reject','2026-08-26 05:19:37.262873'),('8ba7137d-80da-4533-a53e-639f666a68b0','collections','reject','2026-08-26 05:19:37.262873'),('8d1e449f-7b59-4f33-96fb-4a2f0e8bca78','users','delete','2026-08-26 05:19:37.262873'),('8e8eee99-fdae-42fe-a55f-516f490b3e0c','backup','view','2026-08-26 05:19:37.262873'),('8f811277-6b4e-4660-a292-5a5c867e9e70','accounting','reject','2026-08-26 05:19:37.262873'),('900e5c4a-e749-4511-a4c7-92065d69cc7d','society','create','2026-08-26 05:19:37.262873'),('91ffefd3-8db9-4857-8c6c-5420ce8f5792','society','approve','2026-08-26 05:19:37.262873'),('93d641c0-e4cc-43e8-b45d-989ad1f9bd64','dashboard','manage','2026-08-26 05:19:37.262873'),('986abaea-6eb6-4fcc-a417-a5b997013c33','audit','delete','2026-08-26 05:19:37.262873'),('98cf0341-d170-418a-94a2-11388d702f96','members','approve','2026-08-26 05:19:37.262873'),('9bb6cab5-7e42-4f13-9e8b-2f686a565d84','collections','print','2026-08-26 05:19:37.262873'),('9ceae188-8a0f-40fc-8232-9f0dc22aa28e','settings','delete','2026-08-26 05:19:37.262873'),('9f1eeeda-d5c3-4865-85f8-a775ca442a74','nominees','reject','2026-08-26 05:19:37.262873'),('9fd782e7-4e34-4914-9911-b7817957dddc','nominees','delete','2026-08-26 05:19:37.262873'),('a0c2dd5c-f75d-45f4-bec0-e682973a38db','deposits','approve','2026-08-26 05:19:37.262873'),('a1d3a10a-08fb-4718-943f-aa651a2407d2','nominees','export','2026-08-26 05:19:37.262873'),('a459ec6f-d146-4a49-a39b-3b384e07a88e','nominees','approve','2026-08-26 05:19:37.262873'),('a88806d3-65c2-4dd4-9084-7823a7f90fca','audit','print','2026-08-26 05:19:37.262873'),('aac8cd6a-b450-4f23-a2f0-0bfd21d2fee6','collections','edit','2026-08-26 05:19:37.262873'),('aaf46829-17db-43af-b1b3-f1509b25ada6','settings','manage','2026-08-26 05:19:37.262873'),('acb870dd-361b-4abe-98fe-b1c852d06084','audit','export','2026-08-26 05:19:37.262873'),('aea58bf1-7b13-49ef-940a-b6c7a4d2fa58','settings','edit','2026-08-26 05:19:37.262873'),('af5020d1-c660-4337-928f-544478d71fd0','members','edit','2026-08-26 05:19:37.262873'),('b04ff72a-82cb-444d-89bc-52650f842e88','kyc','approve','2026-08-26 05:19:37.262873'),('b1a5efb9-b9b3-4648-88f7-dc9948e6b54d','users','print','2026-08-26 05:19:37.262873'),('b3b58b74-6703-488b-9701-ff558555e08f','loans','approve','2026-08-26 05:19:37.262873'),('b3c1d425-ebf2-473c-afb0-6f8714716d1d','loans','view','2026-08-26 05:19:37.262873'),('b4675316-e369-4b64-91d0-d6b577138d32','backup','print','2026-08-26 05:19:37.262873'),('b6adfbcc-9335-43bb-a480-e22165b8f8a7','share_capital','edit','2026-08-26 05:19:37.262873'),('b8b6f321-1c2d-47d2-b7e8-a95dfea20158','dashboard','view','2026-08-26 05:19:37.262873'),('b8da60cd-f9dc-4161-9270-0e58c8fb6b3c','accounting','create','2026-08-26 05:19:37.262873'),('b94db2b2-aae6-4413-99cc-608d61cf331b','dashboard','delete','2026-08-26 05:19:37.262873'),('b973a948-1d7a-43af-9858-597805074f3a','dashboard','edit','2026-08-26 05:19:37.262873'),('bcc73519-a98e-4701-81ed-aa5b6db67d1e','kyc','create','2026-08-26 05:19:37.262873'),('c08bdf56-9c13-4416-af29-245096a8248e','society','delete','2026-08-26 05:19:37.262873'),('c1424b6f-e6cc-4a6d-975f-0ad8c5b8dd05','permissions','export','2026-08-26 05:19:37.262873'),('c21e61f3-1a8f-404e-b410-499a0651408b','roles','delete','2026-08-26 05:19:37.262873'),('c39fb2a8-258d-420d-bcb0-b26ae10cf819','collections','delete','2026-08-26 05:19:37.262873'),('c3a6b0d1-d2b5-4412-a281-358c2deca7af','collections','view','2026-08-26 05:19:37.262873'),('c68d9c7b-8321-4a22-92a8-95730507b7e5','collections','approve','2026-08-26 05:19:37.262873'),('c88250a3-ccec-4e88-943b-3702be19bddc','backup','export','2026-08-26 05:19:37.262873'),('cb355585-a925-4b09-a3cf-4f522ace953f','share_capital','create','2026-08-26 05:19:37.262873'),('ce06e7dc-920a-499a-b15e-969c20583e31','audit','approve','2026-08-26 05:19:37.262873'),('d0bf0903-d485-4ffa-aa57-7b1aa0253535','users','manage','2026-08-26 05:19:37.262873'),('d10b0a73-7d53-4f72-97c3-c02253fe999f','users','create','2026-08-26 05:19:37.262873'),('d10d084f-7f36-4ed1-8398-0707af2e0658','share_capital','view','2026-08-26 05:19:37.262873'),('d4fafac0-9bf5-49a5-a3cc-6dad7e42bc2a','accounting','edit','2026-08-26 05:19:37.262873'),('d6a2bacc-f965-4203-bf3d-137a127c047a','roles','view','2026-08-26 05:19:37.262873'),('d89e91a5-2e68-4cb9-9f63-c4b07a112bd6','users','edit','2026-08-26 05:19:37.262873'),('db0cf432-7cba-41d3-9f5a-546f1eb996d8','deposits','edit','2026-08-26 05:19:37.262873'),('dd0d81e3-438b-406e-9609-44fd7dad67b6','reports','approve','2026-08-26 05:19:37.262873'),('e058c1f9-35c7-4be8-a229-73e6f7210718','members','print','2026-08-26 05:19:37.262873'),('e06905e8-df53-499f-b104-1292ae7f2d4a','permissions','create','2026-08-26 05:19:37.262873'),('e905b604-15e3-4035-b847-0e2c80374433','loans','manage','2026-08-26 05:19:37.262873'),('e95b20f0-3431-453d-a380-fa619107377d','accounting','export','2026-08-26 05:19:37.262873'),('ebaf2d3d-1578-4c98-a981-a33771d5325a','accounting','delete','2026-08-26 05:19:37.262873'),('ebcef85a-8b3c-4aec-8c94-4b22ade67d68','savings','reject','2026-08-26 05:19:37.262873'),('ec8d4c69-c5ac-4ddd-b099-42a027956c48','nominees','print','2026-08-26 05:19:37.262873'),('ee62edf0-c59c-4ed6-a82c-1939cdef551c','accounting','view','2026-08-26 05:19:37.262873'),('eedd10a7-5f4a-45a9-906a-301d0fc85aae','kyc','delete','2026-08-26 05:19:37.262873'),('f15b7ef4-3429-41e3-b0fc-032982cbec08','society','view','2026-08-26 05:19:37.262873'),('f2131c5c-bac9-4e11-85f5-18d6072f3cb3','users','approve','2026-08-26 05:19:37.262873'),('f47c0d6f-68ea-4d24-b129-0ac269f002c8','loans','print','2026-08-26 05:19:37.262873'),('f52f6733-62da-473b-9816-1e7b256051ff','society','manage','2026-08-26 05:19:37.262873'),('f708a3c9-5e45-42e8-a864-468210048e5a','nominees','view','2026-08-26 05:19:37.262873'),('f895c329-a269-45ea-9df4-4a07eb55e4d1','permissions','reject','2026-08-26 05:19:37.262873'),('f8bc6198-2d76-496e-9153-fc90e2d85cd2','loans','create','2026-08-26 05:19:37.262873'),('fc5d2c8c-6b35-4b16-b3dc-a16cfeb54b66','society','print','2026-08-26 05:19:37.262873'),('fee72a66-1e87-434f-86a4-060ebfd2cbe6','backup','delete','2026-08-26 05:19:37.262873');
/*!40000 ALTER TABLE `permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `role_permissions`
--

DROP TABLE IF EXISTS `role_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `role_permissions` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `role_code` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `permission_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_role_permissions` (`role_code`,`permission_id`),
  KEY `ix_role_permissions_permission` (`permission_id`),
  CONSTRAINT `fk_role_permissions_perm` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_role_permissions_role` FOREIGN KEY (`role_code`) REFERENCES `roles` (`code`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `role_permissions`
--

LOCK TABLES `role_permissions` WRITE;
/*!40000 ALTER TABLE `role_permissions` DISABLE KEYS */;
INSERT INTO `role_permissions` VALUES ('16fcd6c1-c3a6-11f1-b9a5-0a0027000014','super_admin','16e0544b-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcd7d5-c3a6-11f1-b9a5-0a0027000014','super_admin','16ec8e72-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcd804-c3a6-11f1-b9a5-0a0027000014','super_admin','16f2dee2-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcd82f-c3a6-11f1-b9a5-0a0027000014','super_admin','16e9ea68-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcd85a-c3a6-11f1-b9a5-0a0027000014','super_admin','16f0307c-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcd885-c3a6-11f1-b9a5-0a0027000014','super_admin','16e6198c-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fceb7a-c3a6-11f1-b9a5-0a0027000014','society_admin','16e0544b-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcec93-c3a6-11f1-b9a5-0a0027000014','society_admin','16ec8e72-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcecc6-c3a6-11f1-b9a5-0a0027000014','society_admin','16f2dee2-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcecf8-c3a6-11f1-b9a5-0a0027000014','society_admin','16e9ea68-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fced24-c3a6-11f1-b9a5-0a0027000014','society_admin','16f0307c-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fced4f-c3a6-11f1-b9a5-0a0027000014','society_admin','16e6198c-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcf878-c3a6-11f1-b9a5-0a0027000014','manager','16e0544b-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcf8f4-c3a6-11f1-b9a5-0a0027000014','manager','16ec8e72-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcf91e-c3a6-11f1-b9a5-0a0027000014','manager','16f2dee2-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcf97c-c3a6-11f1-b9a5-0a0027000014','manager','16e9ea68-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcf9a8-c3a6-11f1-b9a5-0a0027000014','manager','16f0307c-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fcf9cf-c3a6-11f1-b9a5-0a0027000014','manager','16e6198c-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fd0617-c3a6-11f1-b9a5-0a0027000014','accountant','16e0544b-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fd066a-c3a6-11f1-b9a5-0a0027000014','accountant','16ec8e72-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fd0692-c3a6-11f1-b9a5-0a0027000014','accountant','16f2dee2-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fd06b8-c3a6-11f1-b9a5-0a0027000014','accountant','16e9ea68-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fd06de-c3a6-11f1-b9a5-0a0027000014','accountant','16f0307c-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('16fd0703-c3a6-11f1-b9a5-0a0027000014','accountant','16e6198c-c3a6-11f1-b9a5-0a0027000014','2026-10-09 11:25:54.243623'),('4fc58342-a2d4-11f1-b075-c8f750589170','loan_officer','4fc022bc-a2d4-11f1-b075-c8f750589170','2026-08-28 17:03:38.028131'),('4fc58fa3-a2d4-11f1-b075-c8f750589170','manager','4fc022bc-a2d4-11f1-b075-c8f750589170','2026-08-28 17:03:38.028131'),('4fc5a926-a2d4-11f1-b075-c8f750589170','society_admin','4fc022bc-a2d4-11f1-b075-c8f750589170','2026-08-28 17:03:38.028131'),('4fc5c286-a2d4-11f1-b075-c8f750589170','super_admin','4fc022bc-a2d4-11f1-b075-c8f750589170','2026-08-28 17:03:38.028131'),('4fc90399-a2d4-11f1-b075-c8f750589170','accountant','4fc274e9-a2d4-11f1-b075-c8f750589170','2026-08-28 17:03:38.053157'),('4fc90433-a2d4-11f1-b075-c8f750589170','loan_officer','4fc274e9-a2d4-11f1-b075-c8f750589170','2026-08-28 17:03:38.053157'),('4fc904a2-a2d4-11f1-b075-c8f750589170','manager','4fc274e9-a2d4-11f1-b075-c8f750589170','2026-08-28 17:03:38.053157'),('4fc90514-a2d4-11f1-b075-c8f750589170','society_admin','4fc274e9-a2d4-11f1-b075-c8f750589170','2026-08-28 17:03:38.053157'),('4fc9058a-a2d4-11f1-b075-c8f750589170','super_admin','4fc274e9-a2d4-11f1-b075-c8f750589170','2026-08-28 17:03:38.053157'),('a1ee0261-a144-11f1-b413-c8f750589170','accountant','b8da60cd-f9dc-4161-9270-0e58c8fb6b3c','2026-08-26 17:22:37.173346'),('a1ee2fb1-a144-11f1-b413-c8f750589170','accountant','d4fafac0-9bf5-49a5-a3cc-6dad7e42bc2a','2026-08-26 17:22:37.173346'),('a1ee30ce-a144-11f1-b413-c8f750589170','accountant','e95b20f0-3431-453d-a380-fa619107377d','2026-08-26 17:22:37.173346'),('a1ee3173-a144-11f1-b413-c8f750589170','accountant','314f119a-ad3e-46aa-bdd5-59589160ba50','2026-08-26 17:22:37.173346'),('a1ee3207-a144-11f1-b413-c8f750589170','accountant','ee62edf0-c59c-4ed6-a82c-1939cdef551c','2026-08-26 17:22:37.173346'),('a1ee32a3-a144-11f1-b413-c8f750589170','accountant','0ab1cd73-feca-4ce1-b29f-4336f8346668','2026-08-26 17:22:37.173346'),('a1ee332d-a144-11f1-b413-c8f750589170','accountant','b973a948-1d7a-43af-9858-597805074f3a','2026-08-26 17:22:37.173346'),('a1ee33be-a144-11f1-b413-c8f750589170','accountant','0c6eed18-ba1d-4cf5-9adf-efa15433ca2c','2026-08-26 17:22:37.173346'),('a1ee344d-a144-11f1-b413-c8f750589170','accountant','1e12eb15-65dd-44fc-a317-54843565577a','2026-08-26 17:22:37.173346'),('a1ee34d9-a144-11f1-b413-c8f750589170','accountant','b8b6f321-1c2d-47d2-b7e8-a95dfea20158','2026-08-26 17:22:37.173346'),('a1ee356a-a144-11f1-b413-c8f750589170','accountant','840f3aee-de90-4536-8c59-fdd930987536','2026-08-26 17:22:37.173346'),('a1ee35fb-a144-11f1-b413-c8f750589170','accountant','db0cf432-7cba-41d3-9f5a-546f1eb996d8','2026-08-26 17:22:37.173346'),('a1ee368a-a144-11f1-b413-c8f750589170','accountant','3dfd0c54-084a-4438-8eec-76cf14d8caf9','2026-08-26 17:22:37.173346'),('a1ee371c-a144-11f1-b413-c8f750589170','accountant','4842de59-1fe3-4229-8a25-362464c9e636','2026-08-26 17:22:37.173346'),('a1ee37b3-a144-11f1-b413-c8f750589170','accountant','57c76405-50f1-4004-998e-a0861f25ded6','2026-08-26 17:22:37.173346'),('a1ee383e-a144-11f1-b413-c8f750589170','accountant','f8bc6198-2d76-496e-9153-fc90e2d85cd2','2026-08-26 17:22:37.173346'),('a1ee38dd-a144-11f1-b413-c8f750589170','accountant','80937b57-0214-44d9-915b-5a8d9bb3ed65','2026-08-26 17:22:37.173346'),('a1ee3971-a144-11f1-b413-c8f750589170','accountant','78fa81c8-8f67-4099-bd68-c0b6616dffd4','2026-08-26 17:22:37.173346'),('a1ee3a01-a144-11f1-b413-c8f750589170','accountant','f47c0d6f-68ea-4d24-b129-0ac269f002c8','2026-08-26 17:22:37.173346'),('a1ee3a9c-a144-11f1-b413-c8f750589170','accountant','b3c1d425-ebf2-473c-afb0-6f8714716d1d','2026-08-26 17:22:37.173346'),('a1ee3b36-a144-11f1-b413-c8f750589170','accountant','13f2d1c4-41db-4663-8e5f-23db9226db7a','2026-08-26 17:22:37.173346'),('a1ee3bc7-a144-11f1-b413-c8f750589170','accountant','af5020d1-c660-4337-928f-544478d71fd0','2026-08-26 17:22:37.173346'),('a1ee3c53-a144-11f1-b413-c8f750589170','accountant','0e880c3a-b7f8-4014-8788-72aec2ce828e','2026-08-26 17:22:37.173346'),('a1ee3ce4-a144-11f1-b413-c8f750589170','accountant','e058c1f9-35c7-4be8-a229-73e6f7210718','2026-08-26 17:22:37.173346'),('a1ee3d7e-a144-11f1-b413-c8f750589170','accountant','53e55b31-963c-492d-8db8-1c1070cb36a9','2026-08-26 17:22:37.173346'),('a1ee3e0c-a144-11f1-b413-c8f750589170','accountant','1fba2cf9-a155-40cb-96fa-3ed454b48f57','2026-08-26 17:22:37.173346'),('a1ee3ea0-a144-11f1-b413-c8f750589170','accountant','7155a50f-7112-4b4b-9f6a-4a093c08d9fd','2026-08-26 17:22:37.173346'),('a1ee3f30-a144-11f1-b413-c8f750589170','accountant','478e50da-d958-4145-960e-e16a8dcdf8d2','2026-08-26 17:22:37.173346'),('a1ee3fbc-a144-11f1-b413-c8f750589170','accountant','2ef7af2a-cec4-44a2-8ede-0ddd927e7922','2026-08-26 17:22:37.173346'),('a1ee4053-a144-11f1-b413-c8f750589170','accountant','87f67e8d-4d16-4f31-953c-93de50650c30','2026-08-26 17:22:37.173346'),('a1ee40e6-a144-11f1-b413-c8f750589170','accountant','3397f1b4-9e5b-4610-a133-7cab3385b18a','2026-08-26 17:22:37.173346'),('a1ee4173-a144-11f1-b413-c8f750589170','accountant','5a8b129a-9a4b-4dc3-a408-94b06d1544a8','2026-08-26 17:22:37.173346'),('a1ee420c-a144-11f1-b413-c8f750589170','accountant','80f4adee-c30d-466d-8831-c89a963858e7','2026-08-26 17:22:37.173346'),('a1ee429a-a144-11f1-b413-c8f750589170','accountant','6e9d801d-ca79-4835-a628-97ccd19d1398','2026-08-26 17:22:37.173346'),('a1ee4334-a144-11f1-b413-c8f750589170','accountant','45f18315-e319-47ee-b95f-a3d7101e6198','2026-08-26 17:22:37.173346'),('a1ee43c5-a144-11f1-b413-c8f750589170','cashier','7b27ef10-20a5-45d6-9e69-ef2b3df41027','2026-08-26 17:22:37.173346'),('a1ee4459-a144-11f1-b413-c8f750589170','cashier','9bb6cab5-7e42-4f13-9e8b-2f686a565d84','2026-08-26 17:22:37.173346'),('a1ee44ed-a144-11f1-b413-c8f750589170','cashier','c3a6b0d1-d2b5-4412-a281-358c2deca7af','2026-08-26 17:22:37.173346'),('a1ee457f-a144-11f1-b413-c8f750589170','cashier','0ab1cd73-feca-4ce1-b29f-4336f8346668','2026-08-26 17:22:37.173346'),('a1ee4617-a144-11f1-b413-c8f750589170','cashier','1e12eb15-65dd-44fc-a317-54843565577a','2026-08-26 17:22:37.173346'),('a1ee46ad-a144-11f1-b413-c8f750589170','cashier','b8b6f321-1c2d-47d2-b7e8-a95dfea20158','2026-08-26 17:22:37.173346'),('a1ee4749-a144-11f1-b413-c8f750589170','cashier','840f3aee-de90-4536-8c59-fdd930987536','2026-08-26 17:22:37.173346'),('a1ee47de-a144-11f1-b413-c8f750589170','cashier','4842de59-1fe3-4229-8a25-362464c9e636','2026-08-26 17:22:37.173346'),('a1ee4876-a144-11f1-b413-c8f750589170','cashier','57c76405-50f1-4004-998e-a0861f25ded6','2026-08-26 17:22:37.173346'),('a1ee490f-a144-11f1-b413-c8f750589170','cashier','13f2d1c4-41db-4663-8e5f-23db9226db7a','2026-08-26 17:22:37.173346'),('a1ee49a4-a144-11f1-b413-c8f750589170','cashier','e058c1f9-35c7-4be8-a229-73e6f7210718','2026-08-26 17:22:37.173346'),('a1ee4a4b-a144-11f1-b413-c8f750589170','cashier','53e55b31-963c-492d-8db8-1c1070cb36a9','2026-08-26 17:22:37.173346'),('a1ee4ae8-a144-11f1-b413-c8f750589170','cashier','3397f1b4-9e5b-4610-a133-7cab3385b18a','2026-08-26 17:22:37.173346'),('a1ee4b7f-a144-11f1-b413-c8f750589170','cashier','6e9d801d-ca79-4835-a628-97ccd19d1398','2026-08-26 17:22:37.173346'),('a1ee4c1a-a144-11f1-b413-c8f750589170','cashier','45f18315-e319-47ee-b95f-a3d7101e6198','2026-08-26 17:22:37.173346'),('a1ee4cb3-a144-11f1-b413-c8f750589170','loan_officer','c68d9c7b-8321-4a22-92a8-95730507b7e5','2026-08-26 17:22:37.173346'),('a1ee4d48-a144-11f1-b413-c8f750589170','loan_officer','7b27ef10-20a5-45d6-9e69-ef2b3df41027','2026-08-26 17:22:37.173346'),('a1ee4de2-a144-11f1-b413-c8f750589170','loan_officer','aac8cd6a-b450-4f23-a2f0-0bfd21d2fee6','2026-08-26 17:22:37.173346'),('a1ee4e7f-a144-11f1-b413-c8f750589170','loan_officer','1fef4626-8603-45d1-a3dd-606f05024cfe','2026-08-26 17:22:37.173346'),('a1ee4f14-a144-11f1-b413-c8f750589170','loan_officer','9bb6cab5-7e42-4f13-9e8b-2f686a565d84','2026-08-26 17:22:37.173346'),('a1ee4fb2-a144-11f1-b413-c8f750589170','loan_officer','8ba7137d-80da-4533-a53e-639f666a68b0','2026-08-26 17:22:37.173346'),('a1ee504c-a144-11f1-b413-c8f750589170','loan_officer','c3a6b0d1-d2b5-4412-a281-358c2deca7af','2026-08-26 17:22:37.173346'),('a1ee50ef-a144-11f1-b413-c8f750589170','loan_officer','660d4def-e982-468d-8bbb-02549d5c3b69','2026-08-26 17:22:37.173346'),('a1ee5183-a144-11f1-b413-c8f750589170','loan_officer','0ab1cd73-feca-4ce1-b29f-4336f8346668','2026-08-26 17:22:37.173346'),('a1ee5222-a144-11f1-b413-c8f750589170','loan_officer','b973a948-1d7a-43af-9858-597805074f3a','2026-08-26 17:22:37.173346'),('a1ee545d-a144-11f1-b413-c8f750589170','loan_officer','0c6eed18-ba1d-4cf5-9adf-efa15433ca2c','2026-08-26 17:22:37.173346'),('a1ee5583-a144-11f1-b413-c8f750589170','loan_officer','1e12eb15-65dd-44fc-a317-54843565577a','2026-08-26 17:22:37.173346'),('a1ee56e2-a144-11f1-b413-c8f750589170','loan_officer','713fc57e-6614-4fae-b53e-e70291c27b7a','2026-08-26 17:22:37.173346'),('a1ee5844-a144-11f1-b413-c8f750589170','loan_officer','b8b6f321-1c2d-47d2-b7e8-a95dfea20158','2026-08-26 17:22:37.173346'),('a1ee5946-a144-11f1-b413-c8f750589170','loan_officer','b04ff72a-82cb-444d-89bc-52650f842e88','2026-08-26 17:22:37.173346'),('a1ee59ef-a144-11f1-b413-c8f750589170','loan_officer','bcc73519-a98e-4701-81ed-aa5b6db67d1e','2026-08-26 17:22:37.173346'),('a1ee5a9d-a144-11f1-b413-c8f750589170','loan_officer','0dbecbd2-5993-4733-8167-f0fc664c6270','2026-08-26 17:22:37.173346'),('a1ee5b3d-a144-11f1-b413-c8f750589170','loan_officer','76a67e79-a812-46c3-8daa-1bf1cf587c80','2026-08-26 17:22:37.173346'),('a1ee5bdf-a144-11f1-b413-c8f750589170','loan_officer','502b841d-e126-4fcc-8238-9cb2686872de','2026-08-26 17:22:37.173346'),('a1ee5c74-a144-11f1-b413-c8f750589170','loan_officer','5dab83b1-ccda-4dac-8eef-f80b613c4cc3','2026-08-26 17:22:37.173346'),('a1ee5d0b-a144-11f1-b413-c8f750589170','loan_officer','2f89568b-0d4c-4981-8959-3d3ef34021ba','2026-08-26 17:22:37.173346'),('a1ee5da8-a144-11f1-b413-c8f750589170','loan_officer','b3b58b74-6703-488b-9701-ff558555e08f','2026-08-26 17:22:37.173346'),('a1ee5e43-a144-11f1-b413-c8f750589170','loan_officer','f8bc6198-2d76-496e-9153-fc90e2d85cd2','2026-08-26 17:22:37.173346'),('a1ee5eea-a144-11f1-b413-c8f750589170','loan_officer','80937b57-0214-44d9-915b-5a8d9bb3ed65','2026-08-26 17:22:37.173346'),('a1ee5f89-a144-11f1-b413-c8f750589170','loan_officer','78fa81c8-8f67-4099-bd68-c0b6616dffd4','2026-08-26 17:22:37.173346'),('a1ee6025-a144-11f1-b413-c8f750589170','loan_officer','f47c0d6f-68ea-4d24-b129-0ac269f002c8','2026-08-26 17:22:37.173346'),('a1ee60d0-a144-11f1-b413-c8f750589170','loan_officer','7c84f92e-cfa1-476d-9139-ded7d37f514d','2026-08-26 17:22:37.173346'),('a1ee616b-a144-11f1-b413-c8f750589170','loan_officer','b3c1d425-ebf2-473c-afb0-6f8714716d1d','2026-08-26 17:22:37.173346'),('a1ee6211-a144-11f1-b413-c8f750589170','loan_officer','98cf0341-d170-418a-94a2-11388d702f96','2026-08-26 17:22:37.173346'),('a1ee62ac-a144-11f1-b413-c8f750589170','loan_officer','13f2d1c4-41db-4663-8e5f-23db9226db7a','2026-08-26 17:22:37.173346'),('a1ee6356-a144-11f1-b413-c8f750589170','loan_officer','af5020d1-c660-4337-928f-544478d71fd0','2026-08-26 17:22:37.173346'),('a1ee63f3-a144-11f1-b413-c8f750589170','loan_officer','0e880c3a-b7f8-4014-8788-72aec2ce828e','2026-08-26 17:22:37.173346'),('a1ee6491-a144-11f1-b413-c8f750589170','loan_officer','e058c1f9-35c7-4be8-a229-73e6f7210718','2026-08-26 17:22:37.173346'),('a1ee6540-a144-11f1-b413-c8f750589170','loan_officer','472bef7c-2b54-438f-8b7a-253d1a6dab88','2026-08-26 17:22:37.173346'),('a1ee65dc-a144-11f1-b413-c8f750589170','loan_officer','53e55b31-963c-492d-8db8-1c1070cb36a9','2026-08-26 17:22:37.173346'),('a1ee6683-a144-11f1-b413-c8f750589170','loan_officer','dd0d81e3-438b-406e-9609-44fd7dad67b6','2026-08-26 17:22:37.173346'),('a1ee6726-a144-11f1-b413-c8f750589170','loan_officer','1fba2cf9-a155-40cb-96fa-3ed454b48f57','2026-08-26 17:22:37.173346'),('a1ee67c4-a144-11f1-b413-c8f750589170','loan_officer','7155a50f-7112-4b4b-9f6a-4a093c08d9fd','2026-08-26 17:22:37.173346'),('a1ee6866-a144-11f1-b413-c8f750589170','loan_officer','478e50da-d958-4145-960e-e16a8dcdf8d2','2026-08-26 17:22:37.173346'),('a1ee6909-a144-11f1-b413-c8f750589170','loan_officer','2ef7af2a-cec4-44a2-8ede-0ddd927e7922','2026-08-26 17:22:37.173346'),('a1ee69aa-a144-11f1-b413-c8f750589170','loan_officer','3262cfb3-8797-4876-aa58-67d209604664','2026-08-26 17:22:37.173346'),('a1ee6a3d-a144-11f1-b413-c8f750589170','loan_officer','87f67e8d-4d16-4f31-953c-93de50650c30','2026-08-26 17:22:37.173346'),('a1ee6ae1-a144-11f1-b413-c8f750589170','manager','01ab844a-68eb-407f-97d0-3485bfc6c3d1','2026-08-26 17:22:37.173346'),('a1ee6b7c-a144-11f1-b413-c8f750589170','manager','b8da60cd-f9dc-4161-9270-0e58c8fb6b3c','2026-08-26 17:22:37.173346'),('a1ee6c19-a144-11f1-b413-c8f750589170','manager','d4fafac0-9bf5-49a5-a3cc-6dad7e42bc2a','2026-08-26 17:22:37.173346'),('a1ee6cba-a144-11f1-b413-c8f750589170','manager','e95b20f0-3431-453d-a380-fa619107377d','2026-08-26 17:22:37.173346'),('a1ee6d60-a144-11f1-b413-c8f750589170','manager','314f119a-ad3e-46aa-bdd5-59589160ba50','2026-08-26 17:22:37.173346'),('a1ee6dfa-a144-11f1-b413-c8f750589170','manager','8f811277-6b4e-4660-a292-5a5c867e9e70','2026-08-26 17:22:37.173346'),('a1ee6e95-a144-11f1-b413-c8f750589170','manager','ee62edf0-c59c-4ed6-a82c-1939cdef551c','2026-08-26 17:22:37.173346'),('a1ee6f38-a144-11f1-b413-c8f750589170','manager','ce06e7dc-920a-499a-b15e-969c20583e31','2026-08-26 17:22:37.173346'),('a1ee6fd7-a144-11f1-b413-c8f750589170','manager','4d1e9ae8-a428-45a9-8bad-dab7080f535d','2026-08-26 17:22:37.173346'),('a1ee706e-a144-11f1-b413-c8f750589170','manager','3d4a1653-7f6e-450f-b029-ab4454f1ef68','2026-08-26 17:22:37.173346'),('a1ee7109-a144-11f1-b413-c8f750589170','manager','acb870dd-361b-4abe-98fe-b1c852d06084','2026-08-26 17:22:37.173346'),('a1ee719e-a144-11f1-b413-c8f750589170','manager','a88806d3-65c2-4dd4-9084-7823a7f90fca','2026-08-26 17:22:37.173346'),('a1ee723a-a144-11f1-b413-c8f750589170','manager','2117afbe-ea98-4281-9171-32cfec234eea','2026-08-26 17:22:37.173346'),('a1ee72d4-a144-11f1-b413-c8f750589170','manager','3495b4cd-62b2-44b6-910a-6c4e4afcbb27','2026-08-26 17:22:37.173346'),('a1ee736e-a144-11f1-b413-c8f750589170','manager','c68d9c7b-8321-4a22-92a8-95730507b7e5','2026-08-26 17:22:37.173346'),('a1ee740c-a144-11f1-b413-c8f750589170','manager','7b27ef10-20a5-45d6-9e69-ef2b3df41027','2026-08-26 17:22:37.173346'),('a1ee74b3-a144-11f1-b413-c8f750589170','manager','aac8cd6a-b450-4f23-a2f0-0bfd21d2fee6','2026-08-26 17:22:37.173346'),('a1ee7551-a144-11f1-b413-c8f750589170','manager','1fef4626-8603-45d1-a3dd-606f05024cfe','2026-08-26 17:22:37.173346'),('a1ee7600-a144-11f1-b413-c8f750589170','manager','9bb6cab5-7e42-4f13-9e8b-2f686a565d84','2026-08-26 17:22:37.173346'),('a1ee76a6-a144-11f1-b413-c8f750589170','manager','8ba7137d-80da-4533-a53e-639f666a68b0','2026-08-26 17:22:37.173346'),('a1ee7746-a144-11f1-b413-c8f750589170','manager','c3a6b0d1-d2b5-4412-a281-358c2deca7af','2026-08-26 17:22:37.173346'),('a1ee77e8-a144-11f1-b413-c8f750589170','manager','660d4def-e982-468d-8bbb-02549d5c3b69','2026-08-26 17:22:37.173346'),('a1ee7883-a144-11f1-b413-c8f750589170','manager','0ab1cd73-feca-4ce1-b29f-4336f8346668','2026-08-26 17:22:37.173346'),('a1ee792d-a144-11f1-b413-c8f750589170','manager','b973a948-1d7a-43af-9858-597805074f3a','2026-08-26 17:22:37.173346'),('a1ee79fb-a144-11f1-b413-c8f750589170','manager','0c6eed18-ba1d-4cf5-9adf-efa15433ca2c','2026-08-26 17:22:37.173346'),('a1ee7ac3-a144-11f1-b413-c8f750589170','manager','1e12eb15-65dd-44fc-a317-54843565577a','2026-08-26 17:22:37.173346'),('a1ee7b6e-a144-11f1-b413-c8f750589170','manager','713fc57e-6614-4fae-b53e-e70291c27b7a','2026-08-26 17:22:37.173346'),('a1ee7c0f-a144-11f1-b413-c8f750589170','manager','b8b6f321-1c2d-47d2-b7e8-a95dfea20158','2026-08-26 17:22:37.173346'),('a1ee7cba-a144-11f1-b413-c8f750589170','manager','a0c2dd5c-f75d-45f4-bec0-e682973a38db','2026-08-26 17:22:37.173346'),('a1ee7d58-a144-11f1-b413-c8f750589170','manager','840f3aee-de90-4536-8c59-fdd930987536','2026-08-26 17:22:37.173346'),('a1ee7df7-a144-11f1-b413-c8f750589170','manager','db0cf432-7cba-41d3-9f5a-546f1eb996d8','2026-08-26 17:22:37.173346'),('a1ee7e9c-a144-11f1-b413-c8f750589170','manager','3dfd0c54-084a-4438-8eec-76cf14d8caf9','2026-08-26 17:22:37.173346'),('a1ee7f3e-a144-11f1-b413-c8f750589170','manager','4842de59-1fe3-4229-8a25-362464c9e636','2026-08-26 17:22:37.173346'),('a1ee7fdd-a144-11f1-b413-c8f750589170','manager','49ba95f5-66f1-4ef0-9096-34841f2c808d','2026-08-26 17:22:37.173346'),('a1ee8076-a144-11f1-b413-c8f750589170','manager','57c76405-50f1-4004-998e-a0861f25ded6','2026-08-26 17:22:37.173346'),('a1ee8116-a144-11f1-b413-c8f750589170','manager','b04ff72a-82cb-444d-89bc-52650f842e88','2026-08-26 17:22:37.173346'),('a1ee81b7-a144-11f1-b413-c8f750589170','manager','bcc73519-a98e-4701-81ed-aa5b6db67d1e','2026-08-26 17:22:37.173346'),('a1ee8252-a144-11f1-b413-c8f750589170','manager','0dbecbd2-5993-4733-8167-f0fc664c6270','2026-08-26 17:22:37.173346'),('a1ee82ee-a144-11f1-b413-c8f750589170','manager','76a67e79-a812-46c3-8daa-1bf1cf587c80','2026-08-26 17:22:37.173346'),('a1ee84fa-a144-11f1-b413-c8f750589170','manager','502b841d-e126-4fcc-8238-9cb2686872de','2026-08-26 17:22:37.173346'),('a1ee85a3-a144-11f1-b413-c8f750589170','manager','5dab83b1-ccda-4dac-8eef-f80b613c4cc3','2026-08-26 17:22:37.173346'),('a1ee8642-a144-11f1-b413-c8f750589170','manager','2f89568b-0d4c-4981-8959-3d3ef34021ba','2026-08-26 17:22:37.173346'),('a1ee86d8-a144-11f1-b413-c8f750589170','manager','b3b58b74-6703-488b-9701-ff558555e08f','2026-08-26 17:22:37.173346'),('a1ee87a1-a144-11f1-b413-c8f750589170','manager','f8bc6198-2d76-496e-9153-fc90e2d85cd2','2026-08-26 17:22:37.173346'),('a1ee8849-a144-11f1-b413-c8f750589170','manager','80937b57-0214-44d9-915b-5a8d9bb3ed65','2026-08-26 17:22:37.173346'),('a1ee88e6-a144-11f1-b413-c8f750589170','manager','78fa81c8-8f67-4099-bd68-c0b6616dffd4','2026-08-26 17:22:37.173346'),('a1eec0f1-a144-11f1-b413-c8f750589170','manager','f47c0d6f-68ea-4d24-b129-0ac269f002c8','2026-08-26 17:22:37.173346'),('a1eec22f-a144-11f1-b413-c8f750589170','manager','7c84f92e-cfa1-476d-9139-ded7d37f514d','2026-08-26 17:22:37.173346'),('a1eec2ec-a144-11f1-b413-c8f750589170','manager','b3c1d425-ebf2-473c-afb0-6f8714716d1d','2026-08-26 17:22:37.173346'),('a1eec3a2-a144-11f1-b413-c8f750589170','manager','98cf0341-d170-418a-94a2-11388d702f96','2026-08-26 17:22:37.173346'),('a1eec449-a144-11f1-b413-c8f750589170','manager','13f2d1c4-41db-4663-8e5f-23db9226db7a','2026-08-26 17:22:37.173346'),('a1eec4f8-a144-11f1-b413-c8f750589170','manager','af5020d1-c660-4337-928f-544478d71fd0','2026-08-26 17:22:37.173346'),('a1eec59b-a144-11f1-b413-c8f750589170','manager','0e880c3a-b7f8-4014-8788-72aec2ce828e','2026-08-26 17:22:37.173346'),('a1eec641-a144-11f1-b413-c8f750589170','manager','e058c1f9-35c7-4be8-a229-73e6f7210718','2026-08-26 17:22:37.173346'),('a1eec6ed-a144-11f1-b413-c8f750589170','manager','472bef7c-2b54-438f-8b7a-253d1a6dab88','2026-08-26 17:22:37.173346'),('a1eec7be-a144-11f1-b413-c8f750589170','manager','53e55b31-963c-492d-8db8-1c1070cb36a9','2026-08-26 17:22:37.173346'),('a1eec86f-a144-11f1-b413-c8f750589170','manager','a459ec6f-d146-4a49-a39b-3b384e07a88e','2026-08-26 17:22:37.173346'),('a1eec90d-a144-11f1-b413-c8f750589170','manager','2cab6c4f-b3a1-43f7-92e0-ba3c1b7ba791','2026-08-26 17:22:37.173346'),('a1eec9a3-a144-11f1-b413-c8f750589170','manager','362ad0e8-9b46-4580-95d0-eed7eec2cd5f','2026-08-26 17:22:37.173346'),('a1eeca3b-a144-11f1-b413-c8f750589170','manager','a1d3a10a-08fb-4718-943f-aa651a2407d2','2026-08-26 17:22:37.173346'),('a1eecad6-a144-11f1-b413-c8f750589170','manager','ec8d4c69-c5ac-4ddd-b099-42a027956c48','2026-08-26 17:22:37.173346'),('a1eecb7b-a144-11f1-b413-c8f750589170','manager','9f1eeeda-d5c3-4865-85f8-a775ca442a74','2026-08-26 17:22:37.173346'),('a1eecc12-a144-11f1-b413-c8f750589170','manager','f708a3c9-5e45-42e8-a864-468210048e5a','2026-08-26 17:22:37.173346'),('a1eeccb4-a144-11f1-b413-c8f750589170','manager','dd0d81e3-438b-406e-9609-44fd7dad67b6','2026-08-26 17:22:37.173346'),('a1eecd53-a144-11f1-b413-c8f750589170','manager','1fba2cf9-a155-40cb-96fa-3ed454b48f57','2026-08-26 17:22:37.173346'),('a1eecdf5-a144-11f1-b413-c8f750589170','manager','7155a50f-7112-4b4b-9f6a-4a093c08d9fd','2026-08-26 17:22:37.173346'),('a1eece9b-a144-11f1-b413-c8f750589170','manager','478e50da-d958-4145-960e-e16a8dcdf8d2','2026-08-26 17:22:37.173346'),('a1eecf49-a144-11f1-b413-c8f750589170','manager','2ef7af2a-cec4-44a2-8ede-0ddd927e7922','2026-08-26 17:22:37.173346'),('a1eecfee-a144-11f1-b413-c8f750589170','manager','3262cfb3-8797-4876-aa58-67d209604664','2026-08-26 17:22:37.173346'),('a1eed08b-a144-11f1-b413-c8f750589170','manager','87f67e8d-4d16-4f31-953c-93de50650c30','2026-08-26 17:22:37.173346'),('a1eed12d-a144-11f1-b413-c8f750589170','manager','4dfcf8a2-bf09-4eaa-a511-6029fa08083b','2026-08-26 17:22:37.173346'),('a1eed1c2-a144-11f1-b413-c8f750589170','manager','3397f1b4-9e5b-4610-a133-7cab3385b18a','2026-08-26 17:22:37.173346'),('a1eed25e-a144-11f1-b413-c8f750589170','manager','5a8b129a-9a4b-4dc3-a408-94b06d1544a8','2026-08-26 17:22:37.173346'),('a1eed2ff-a144-11f1-b413-c8f750589170','manager','80f4adee-c30d-466d-8831-c89a963858e7','2026-08-26 17:22:37.173346'),('a1eed39d-a144-11f1-b413-c8f750589170','manager','6e9d801d-ca79-4835-a628-97ccd19d1398','2026-08-26 17:22:37.173346'),('a1eed439-a144-11f1-b413-c8f750589170','manager','ebcef85a-8b3c-4aec-8c94-4b22ade67d68','2026-08-26 17:22:37.173346'),('a1eed4d2-a144-11f1-b413-c8f750589170','manager','45f18315-e319-47ee-b95f-a3d7101e6198','2026-08-26 17:22:37.173346'),('a1eed579-a144-11f1-b413-c8f750589170','manager','7cc189fb-f8c8-43fd-9e50-ab352027ec1e','2026-08-26 17:22:37.173346'),('a1eed617-a144-11f1-b413-c8f750589170','manager','cb355585-a925-4b09-a3cf-4f522ace953f','2026-08-26 17:22:37.173346'),('a1eed6cc-a144-11f1-b413-c8f750589170','manager','b6adfbcc-9335-43bb-a480-e22165b8f8a7','2026-08-26 17:22:37.173346'),('a1eed76c-a144-11f1-b413-c8f750589170','manager','58c29054-9b31-44ae-bd59-70b030bf3e2d','2026-08-26 17:22:37.173346'),('a1eed80a-a144-11f1-b413-c8f750589170','manager','818bbb56-87f9-4091-8ce8-a92c0b925d82','2026-08-26 17:22:37.173346'),('a1eed8a8-a144-11f1-b413-c8f750589170','manager','8b0e93d4-d73f-4129-a43d-d27fd98b3c14','2026-08-26 17:22:37.173346'),('a1eed945-a144-11f1-b413-c8f750589170','manager','d10d084f-7f36-4ed1-8398-0707af2e0658','2026-08-26 17:22:37.173346'),('a1eed9dc-a144-11f1-b413-c8f750589170','society_admin','01ab844a-68eb-407f-97d0-3485bfc6c3d1','2026-08-26 17:22:37.173346'),('a1eedb07-a144-11f1-b413-c8f750589170','society_admin','b8da60cd-f9dc-4161-9270-0e58c8fb6b3c','2026-08-26 17:22:37.173346'),('a1eedbcf-a144-11f1-b413-c8f750589170','society_admin','ebaf2d3d-1578-4c98-a981-a33771d5325a','2026-08-26 17:22:37.173346'),('a1eedc91-a144-11f1-b413-c8f750589170','society_admin','d4fafac0-9bf5-49a5-a3cc-6dad7e42bc2a','2026-08-26 17:22:37.173346'),('a1eedd56-a144-11f1-b413-c8f750589170','society_admin','e95b20f0-3431-453d-a380-fa619107377d','2026-08-26 17:22:37.173346'),('a1eede1a-a144-11f1-b413-c8f750589170','society_admin','22ca34fe-d979-41dc-a22c-a0cca05852d8','2026-08-26 17:22:37.173346'),('a1eefe6b-a144-11f1-b413-c8f750589170','society_admin','314f119a-ad3e-46aa-bdd5-59589160ba50','2026-08-26 17:22:37.173346'),('a1eeff63-a144-11f1-b413-c8f750589170','society_admin','8f811277-6b4e-4660-a292-5a5c867e9e70','2026-08-26 17:22:37.173346'),('a1ef000c-a144-11f1-b413-c8f750589170','society_admin','ee62edf0-c59c-4ed6-a82c-1939cdef551c','2026-08-26 17:22:37.173346'),('a1ef00b4-a144-11f1-b413-c8f750589170','society_admin','ce06e7dc-920a-499a-b15e-969c20583e31','2026-08-26 17:22:37.173346'),('a1ef014f-a144-11f1-b413-c8f750589170','society_admin','4d1e9ae8-a428-45a9-8bad-dab7080f535d','2026-08-26 17:22:37.173346'),('a1ef01e1-a144-11f1-b413-c8f750589170','society_admin','986abaea-6eb6-4fcc-a417-a5b997013c33','2026-08-26 17:22:37.173346'),('a1ef0275-a144-11f1-b413-c8f750589170','society_admin','3d4a1653-7f6e-450f-b029-ab4454f1ef68','2026-08-26 17:22:37.173346'),('a1ef030d-a144-11f1-b413-c8f750589170','society_admin','acb870dd-361b-4abe-98fe-b1c852d06084','2026-08-26 17:22:37.173346'),('a1ef03a5-a144-11f1-b413-c8f750589170','society_admin','5a938368-43b1-4af1-8663-d142ed3090bc','2026-08-26 17:22:37.173346'),('a1ef0436-a144-11f1-b413-c8f750589170','society_admin','a88806d3-65c2-4dd4-9084-7823a7f90fca','2026-08-26 17:22:37.173346'),('a1ef04d2-a144-11f1-b413-c8f750589170','society_admin','2117afbe-ea98-4281-9171-32cfec234eea','2026-08-26 17:22:37.173346'),('a1ef0566-a144-11f1-b413-c8f750589170','society_admin','3495b4cd-62b2-44b6-910a-6c4e4afcbb27','2026-08-26 17:22:37.173346'),('a1ef05f9-a144-11f1-b413-c8f750589170','society_admin','68680eab-afda-4633-a464-d762235ad356','2026-08-26 17:22:37.173346'),('a1ef0688-a144-11f1-b413-c8f750589170','society_admin','0f15db56-df7c-4db1-9d33-61840aea5bba','2026-08-26 17:22:37.173346'),('a1ef0719-a144-11f1-b413-c8f750589170','society_admin','6fe89fd1-6e33-4c83-9816-be2e4f34d695','2026-08-26 17:22:37.173346'),('a1ef07a4-a144-11f1-b413-c8f750589170','society_admin','c88250a3-ccec-4e88-943b-3702be19bddc','2026-08-26 17:22:37.173346'),('a1ef0878-a144-11f1-b413-c8f750589170','society_admin','b4675316-e369-4b64-91d0-d6b577138d32','2026-08-26 17:22:37.173346'),('a1ef0926-a144-11f1-b413-c8f750589170','society_admin','4ac4fc11-8724-4686-a8b7-0b70dfb81abd','2026-08-26 17:22:37.173346'),('a1ef09d0-a144-11f1-b413-c8f750589170','society_admin','8e8eee99-fdae-42fe-a55f-516f490b3e0c','2026-08-26 17:22:37.173346'),('a1ef0a7c-a144-11f1-b413-c8f750589170','society_admin','c68d9c7b-8321-4a22-92a8-95730507b7e5','2026-08-26 17:22:37.173346'),('a1ef0b33-a144-11f1-b413-c8f750589170','society_admin','7b27ef10-20a5-45d6-9e69-ef2b3df41027','2026-08-26 17:22:37.173346'),('a1ef0be2-a144-11f1-b413-c8f750589170','society_admin','c39fb2a8-258d-420d-bcb0-b26ae10cf819','2026-08-26 17:22:37.173346'),('a1ef0c93-a144-11f1-b413-c8f750589170','society_admin','aac8cd6a-b450-4f23-a2f0-0bfd21d2fee6','2026-08-26 17:22:37.173346'),('a1ef2aaa-a144-11f1-b413-c8f750589170','society_admin','1fef4626-8603-45d1-a3dd-606f05024cfe','2026-08-26 17:22:37.173346'),('a1ef5249-a144-11f1-b413-c8f750589170','society_admin','767e36e4-03e3-4616-aedb-465cc06efdeb','2026-08-26 17:22:37.173346'),('a1ef5387-a144-11f1-b413-c8f750589170','society_admin','9bb6cab5-7e42-4f13-9e8b-2f686a565d84','2026-08-26 17:22:37.173346'),('a1ef5448-a144-11f1-b413-c8f750589170','society_admin','8ba7137d-80da-4533-a53e-639f666a68b0','2026-08-26 17:22:37.173346'),('a1ef54f1-a144-11f1-b413-c8f750589170','society_admin','c3a6b0d1-d2b5-4412-a281-358c2deca7af','2026-08-26 17:22:37.173346'),('a1ef55ad-a144-11f1-b413-c8f750589170','society_admin','660d4def-e982-468d-8bbb-02549d5c3b69','2026-08-26 17:22:37.173346'),('a1ef565a-a144-11f1-b413-c8f750589170','society_admin','0ab1cd73-feca-4ce1-b29f-4336f8346668','2026-08-26 17:22:37.173346'),('a1ef570e-a144-11f1-b413-c8f750589170','society_admin','b94db2b2-aae6-4413-99cc-608d61cf331b','2026-08-26 17:22:37.173346'),('a1ef57b3-a144-11f1-b413-c8f750589170','society_admin','b973a948-1d7a-43af-9858-597805074f3a','2026-08-26 17:22:37.173346'),('a1ef5857-a144-11f1-b413-c8f750589170','society_admin','0c6eed18-ba1d-4cf5-9adf-efa15433ca2c','2026-08-26 17:22:37.173346'),('a1ef59df-a144-11f1-b413-c8f750589170','society_admin','93d641c0-e4cc-43e8-b45d-989ad1f9bd64','2026-08-26 17:22:37.173346'),('a1ef5b82-a144-11f1-b413-c8f750589170','society_admin','1e12eb15-65dd-44fc-a317-54843565577a','2026-08-26 17:22:37.173346'),('a1ef5c43-a144-11f1-b413-c8f750589170','society_admin','713fc57e-6614-4fae-b53e-e70291c27b7a','2026-08-26 17:22:37.173346'),('a1ef5d93-a144-11f1-b413-c8f750589170','society_admin','a0c2dd5c-f75d-45f4-bec0-e682973a38db','2026-08-26 17:22:37.173346'),('a1ef5e2d-a144-11f1-b413-c8f750589170','society_admin','840f3aee-de90-4536-8c59-fdd930987536','2026-08-26 17:22:37.173346'),('a1ef5ece-a144-11f1-b413-c8f750589170','society_admin','40001dbc-16ac-433c-b4d9-57a39eda7d66','2026-08-26 17:22:37.173346'),('a1ef5f60-a144-11f1-b413-c8f750589170','society_admin','db0cf432-7cba-41d3-9f5a-546f1eb996d8','2026-08-26 17:22:37.173346'),('a1ef5fff-a144-11f1-b413-c8f750589170','society_admin','3dfd0c54-084a-4438-8eec-76cf14d8caf9','2026-08-26 17:22:37.173346'),('a1ef6095-a144-11f1-b413-c8f750589170','society_admin','5d74e39d-3dd8-46fc-a4c4-58cbde4fa31c','2026-08-26 17:22:37.173346'),('a1ef612c-a144-11f1-b413-c8f750589170','society_admin','4842de59-1fe3-4229-8a25-362464c9e636','2026-08-26 17:22:37.173346'),('a1ef61d1-a144-11f1-b413-c8f750589170','society_admin','49ba95f5-66f1-4ef0-9096-34841f2c808d','2026-08-26 17:22:37.173346'),('a1ef6264-a144-11f1-b413-c8f750589170','society_admin','57c76405-50f1-4004-998e-a0861f25ded6','2026-08-26 17:22:37.173346'),('a1ef62fe-a144-11f1-b413-c8f750589170','society_admin','b04ff72a-82cb-444d-89bc-52650f842e88','2026-08-26 17:22:37.173346'),('a1ef6396-a144-11f1-b413-c8f750589170','society_admin','bcc73519-a98e-4701-81ed-aa5b6db67d1e','2026-08-26 17:22:37.173346'),('a1ef6430-a144-11f1-b413-c8f750589170','society_admin','eedd10a7-5f4a-45a9-906a-301d0fc85aae','2026-08-26 17:22:37.173346'),('a1ef64cd-a144-11f1-b413-c8f750589170','society_admin','0dbecbd2-5993-4733-8167-f0fc664c6270','2026-08-26 17:22:37.173346'),('a1ef6580-a144-11f1-b413-c8f750589170','society_admin','76a67e79-a812-46c3-8daa-1bf1cf587c80','2026-08-26 17:22:37.173346'),('a1ef6618-a144-11f1-b413-c8f750589170','society_admin','25d4e32e-86bc-442f-a472-d84cf0d06069','2026-08-26 17:22:37.173346'),('a1ef66a9-a144-11f1-b413-c8f750589170','society_admin','502b841d-e126-4fcc-8238-9cb2686872de','2026-08-26 17:22:37.173346'),('a1ef6745-a144-11f1-b413-c8f750589170','society_admin','5dab83b1-ccda-4dac-8eef-f80b613c4cc3','2026-08-26 17:22:37.173346'),('a1ef67dc-a144-11f1-b413-c8f750589170','society_admin','2f89568b-0d4c-4981-8959-3d3ef34021ba','2026-08-26 17:22:37.173346'),('a1ef6876-a144-11f1-b413-c8f750589170','society_admin','b3b58b74-6703-488b-9701-ff558555e08f','2026-08-26 17:22:37.173346'),('a1ef6916-a144-11f1-b413-c8f750589170','society_admin','f8bc6198-2d76-496e-9153-fc90e2d85cd2','2026-08-26 17:22:37.173346'),('a1ef69c4-a144-11f1-b413-c8f750589170','society_admin','53790226-73dc-4c83-9465-e29e31587506','2026-08-26 17:22:37.173346'),('a1ef6a5c-a144-11f1-b413-c8f750589170','society_admin','80937b57-0214-44d9-915b-5a8d9bb3ed65','2026-08-26 17:22:37.173346'),('a1ef6af2-a144-11f1-b413-c8f750589170','society_admin','78fa81c8-8f67-4099-bd68-c0b6616dffd4','2026-08-26 17:22:37.173346'),('a1ef6b84-a144-11f1-b413-c8f750589170','society_admin','e905b604-15e3-4035-b847-0e2c80374433','2026-08-26 17:22:37.173346'),('a1ef6c1f-a144-11f1-b413-c8f750589170','society_admin','f47c0d6f-68ea-4d24-b129-0ac269f002c8','2026-08-26 17:22:37.173346'),('a1ef6ccb-a144-11f1-b413-c8f750589170','society_admin','7c84f92e-cfa1-476d-9139-ded7d37f514d','2026-08-26 17:22:37.173346'),('a1ef6d61-a144-11f1-b413-c8f750589170','society_admin','b3c1d425-ebf2-473c-afb0-6f8714716d1d','2026-08-26 17:22:37.173346'),('a1ef6e02-a144-11f1-b413-c8f750589170','society_admin','98cf0341-d170-418a-94a2-11388d702f96','2026-08-26 17:22:37.173346'),('a1ef6e9a-a144-11f1-b413-c8f750589170','society_admin','13f2d1c4-41db-4663-8e5f-23db9226db7a','2026-08-26 17:22:37.173346'),('a1ef6f48-a144-11f1-b413-c8f750589170','society_admin','77db1609-c8cd-4eec-a26e-5f1c0cc488b3','2026-08-26 17:22:37.173346'),('a1ef6fda-a144-11f1-b413-c8f750589170','society_admin','af5020d1-c660-4337-928f-544478d71fd0','2026-08-26 17:22:37.173346'),('a1ef7079-a144-11f1-b413-c8f750589170','society_admin','0e880c3a-b7f8-4014-8788-72aec2ce828e','2026-08-26 17:22:37.173346'),('a1ef711c-a144-11f1-b413-c8f750589170','society_admin','088ee251-c3e9-4e88-8921-090772e9265a','2026-08-26 17:22:37.173346'),('a1ef71ae-a144-11f1-b413-c8f750589170','society_admin','e058c1f9-35c7-4be8-a229-73e6f7210718','2026-08-26 17:22:37.173346'),('a1ef7255-a144-11f1-b413-c8f750589170','society_admin','472bef7c-2b54-438f-8b7a-253d1a6dab88','2026-08-26 17:22:37.173346'),('a1ef72f1-a144-11f1-b413-c8f750589170','society_admin','53e55b31-963c-492d-8db8-1c1070cb36a9','2026-08-26 17:22:37.173346'),('a1ef7394-a144-11f1-b413-c8f750589170','society_admin','a459ec6f-d146-4a49-a39b-3b384e07a88e','2026-08-26 17:22:37.173346'),('a1ef7429-a144-11f1-b413-c8f750589170','society_admin','2cab6c4f-b3a1-43f7-92e0-ba3c1b7ba791','2026-08-26 17:22:37.173346'),('a1ef74bd-a144-11f1-b413-c8f750589170','society_admin','9fd782e7-4e34-4914-9911-b7817957dddc','2026-08-26 17:22:37.173346'),('a1ef754e-a144-11f1-b413-c8f750589170','society_admin','362ad0e8-9b46-4580-95d0-eed7eec2cd5f','2026-08-26 17:22:37.173346'),('a1ef75eb-a144-11f1-b413-c8f750589170','society_admin','a1d3a10a-08fb-4718-943f-aa651a2407d2','2026-08-26 17:22:37.173346'),('a1ef767d-a144-11f1-b413-c8f750589170','society_admin','0a1124a5-50c5-45c6-8ca1-0acb04187c04','2026-08-26 17:22:37.173346'),('a1ef7714-a144-11f1-b413-c8f750589170','society_admin','ec8d4c69-c5ac-4ddd-b099-42a027956c48','2026-08-26 17:22:37.173346'),('a1ef77b0-a144-11f1-b413-c8f750589170','society_admin','9f1eeeda-d5c3-4865-85f8-a775ca442a74','2026-08-26 17:22:37.173346'),('a1ef7847-a144-11f1-b413-c8f750589170','society_admin','f708a3c9-5e45-42e8-a864-468210048e5a','2026-08-26 17:22:37.173346'),('a1ef7980-a144-11f1-b413-c8f750589170','society_admin','392e3b94-93b9-4492-9856-f111498e542e','2026-08-26 17:22:37.173346'),('a1ef7a36-a144-11f1-b413-c8f750589170','society_admin','e06905e8-df53-499f-b104-1292ae7f2d4a','2026-08-26 17:22:37.173346'),('a1ef7aef-a144-11f1-b413-c8f750589170','society_admin','3bee3ed4-d5c2-42e6-b1d9-f35b2704e446','2026-08-26 17:22:37.173346'),('a1ef7b9e-a144-11f1-b413-c8f750589170','society_admin','7dca197b-be2f-425f-b989-61c63c83b102','2026-08-26 17:22:37.173346'),('a1ef7c4f-a144-11f1-b413-c8f750589170','society_admin','c1424b6f-e6cc-4a6d-975f-0ad8c5b8dd05','2026-08-26 17:22:37.173346'),('a1ef7cff-a144-11f1-b413-c8f750589170','society_admin','6134d6c4-fc44-4e58-9472-0bf30b52d744','2026-08-26 17:22:37.173346'),('a1efa61c-a144-11f1-b413-c8f750589170','society_admin','17078624-7300-4bf6-b648-1df9d78f3a3e','2026-08-26 17:22:37.173346'),('a1efa761-a144-11f1-b413-c8f750589170','society_admin','f895c329-a269-45ea-9df4-4a07eb55e4d1','2026-08-26 17:22:37.173346'),('a1efa832-a144-11f1-b413-c8f750589170','society_admin','6bcf57bf-c755-491a-a420-151ef18e55d7','2026-08-26 17:22:37.173346'),('a1efa8e4-a144-11f1-b413-c8f750589170','society_admin','dd0d81e3-438b-406e-9609-44fd7dad67b6','2026-08-26 17:22:37.173346'),('a1efa996-a144-11f1-b413-c8f750589170','society_admin','1fba2cf9-a155-40cb-96fa-3ed454b48f57','2026-08-26 17:22:37.173346'),('a1efaa45-a144-11f1-b413-c8f750589170','society_admin','01130785-96e7-453e-b21a-d30ba8bbb1d7','2026-08-26 17:22:37.173346'),('a1efaae6-a144-11f1-b413-c8f750589170','society_admin','7155a50f-7112-4b4b-9f6a-4a093c08d9fd','2026-08-26 17:22:37.173346'),('a1efab9c-a144-11f1-b413-c8f750589170','society_admin','478e50da-d958-4145-960e-e16a8dcdf8d2','2026-08-26 17:22:37.173346'),('a1efac3f-a144-11f1-b413-c8f750589170','society_admin','6c25a34d-d4df-4665-8135-c58cf3034464','2026-08-26 17:22:37.173346'),('a1eface0-a144-11f1-b413-c8f750589170','society_admin','2ef7af2a-cec4-44a2-8ede-0ddd927e7922','2026-08-26 17:22:37.173346'),('a1efad8b-a144-11f1-b413-c8f750589170','society_admin','3262cfb3-8797-4876-aa58-67d209604664','2026-08-26 17:22:37.173346'),('a1efae2f-a144-11f1-b413-c8f750589170','society_admin','87f67e8d-4d16-4f31-953c-93de50650c30','2026-08-26 17:22:37.173346'),('a1efaeda-a144-11f1-b413-c8f750589170','society_admin','175250f1-7949-4938-857a-ffb93aeef420','2026-08-26 17:22:37.173346'),('a1efaf78-a144-11f1-b413-c8f750589170','society_admin','7da16b7e-d5e0-40c0-9e4e-3ac205056735','2026-08-26 17:22:37.173346'),('a1efb014-a144-11f1-b413-c8f750589170','society_admin','c21e61f3-1a8f-404e-b410-499a0651408b','2026-08-26 17:22:37.173346'),('a1efb0b7-a144-11f1-b413-c8f750589170','society_admin','89681be8-ff24-431c-83cb-32ccd1556985','2026-08-26 17:22:37.173346'),('a1efb158-a144-11f1-b413-c8f750589170','society_admin','722f2dbc-0940-4c66-baa9-5b9b820b803c','2026-08-26 17:22:37.173346'),('a1efb1f9-a144-11f1-b413-c8f750589170','society_admin','3f0160ec-0cb0-471d-9383-86ac80aa3748','2026-08-26 17:22:37.173346'),('a1efb28f-a144-11f1-b413-c8f750589170','society_admin','6629b91e-e327-4c69-8179-f3ce6bddfe01','2026-08-26 17:22:37.173346'),('a1efb32b-a144-11f1-b413-c8f750589170','society_admin','403c7447-e3be-4768-8df2-c387842bfb21','2026-08-26 17:22:37.173346'),('a1efb3c1-a144-11f1-b413-c8f750589170','society_admin','d6a2bacc-f965-4203-bf3d-137a127c047a','2026-08-26 17:22:37.173346'),('a1efb45c-a144-11f1-b413-c8f750589170','society_admin','4dfcf8a2-bf09-4eaa-a511-6029fa08083b','2026-08-26 17:22:37.173346'),('a1efb500-a144-11f1-b413-c8f750589170','society_admin','3397f1b4-9e5b-4610-a133-7cab3385b18a','2026-08-26 17:22:37.173346'),('a1efb5a6-a144-11f1-b413-c8f750589170','society_admin','029e009c-ddf3-4d33-8d9b-e9aa32d2eaf8','2026-08-26 17:22:37.173346'),('a1efb648-a144-11f1-b413-c8f750589170','society_admin','5a8b129a-9a4b-4dc3-a408-94b06d1544a8','2026-08-26 17:22:37.173346'),('a1efb6fd-a144-11f1-b413-c8f750589170','society_admin','80f4adee-c30d-466d-8831-c89a963858e7','2026-08-26 17:22:37.173346'),('a1efb7a2-a144-11f1-b413-c8f750589170','society_admin','4083d126-bba2-420e-9fe5-41894922b3b4','2026-08-26 17:22:37.173346'),('a1efb83e-a144-11f1-b413-c8f750589170','society_admin','6e9d801d-ca79-4835-a628-97ccd19d1398','2026-08-26 17:22:37.173346'),('a1efb8e6-a144-11f1-b413-c8f750589170','society_admin','ebcef85a-8b3c-4aec-8c94-4b22ade67d68','2026-08-26 17:22:37.173346'),('a1efb98d-a144-11f1-b413-c8f750589170','society_admin','45f18315-e319-47ee-b95f-a3d7101e6198','2026-08-26 17:22:37.173346'),('a1efba3d-a144-11f1-b413-c8f750589170','society_admin','54fe97de-ff19-4c9c-8641-fab4212b9afc','2026-08-26 17:22:37.173346'),('a1efbadc-a144-11f1-b413-c8f750589170','society_admin','6c1b9258-a72d-41c6-912e-94cd672bdcb0','2026-08-26 17:22:37.173346'),('a1efbb7c-a144-11f1-b413-c8f750589170','society_admin','9ceae188-8a0f-40fc-8232-9f0dc22aa28e','2026-08-26 17:22:37.173346'),('a1efbc19-a144-11f1-b413-c8f750589170','society_admin','aea58bf1-7b13-49ef-940a-b6c7a4d2fa58','2026-08-26 17:22:37.173346'),('a1efbcb7-a144-11f1-b413-c8f750589170','society_admin','3c2e76b1-1782-4814-ae7b-43ca6ac77192','2026-08-26 17:22:37.173346'),('a1efbd54-a144-11f1-b413-c8f750589170','society_admin','aaf46829-17db-43af-b1b3-f1509b25ada6','2026-08-26 17:22:37.173346'),('a1efbdef-a144-11f1-b413-c8f750589170','society_admin','6d1eb1eb-2e79-4143-b9ae-a0254a45d684','2026-08-26 17:22:37.173346'),('a1efbe89-a144-11f1-b413-c8f750589170','society_admin','2c6a4c50-20af-423b-a8d7-d3d7c8ffe334','2026-08-26 17:22:37.173346'),('a1efbf22-a144-11f1-b413-c8f750589170','society_admin','822af14e-62b9-4c94-8004-c111979cb4c1','2026-08-26 17:22:37.173346'),('a1efbfbf-a144-11f1-b413-c8f750589170','society_admin','7cc189fb-f8c8-43fd-9e50-ab352027ec1e','2026-08-26 17:22:37.173346'),('a1efc063-a144-11f1-b413-c8f750589170','society_admin','cb355585-a925-4b09-a3cf-4f522ace953f','2026-08-26 17:22:37.173346'),('a1efc103-a144-11f1-b413-c8f750589170','society_admin','09629827-9ee6-44c4-9915-dc69ee9a5261','2026-08-26 17:22:37.173346'),('a1efc1a4-a144-11f1-b413-c8f750589170','society_admin','b6adfbcc-9335-43bb-a480-e22165b8f8a7','2026-08-26 17:22:37.173346'),('a1efc24b-a144-11f1-b413-c8f750589170','society_admin','58c29054-9b31-44ae-bd59-70b030bf3e2d','2026-08-26 17:22:37.173346'),('a1efc2f0-a144-11f1-b413-c8f750589170','society_admin','6ff9cae8-8509-4b0d-ab97-44882d9f8e98','2026-08-26 17:22:37.173346'),('a1efc38c-a144-11f1-b413-c8f750589170','society_admin','818bbb56-87f9-4091-8ce8-a92c0b925d82','2026-08-26 17:22:37.173346'),('a1efc431-a144-11f1-b413-c8f750589170','society_admin','8b0e93d4-d73f-4129-a43d-d27fd98b3c14','2026-08-26 17:22:37.173346'),('a1efc4d7-a144-11f1-b413-c8f750589170','society_admin','d10d084f-7f36-4ed1-8398-0707af2e0658','2026-08-26 17:22:37.173346'),('a1efc579-a144-11f1-b413-c8f750589170','society_admin','91ffefd3-8db9-4857-8c6c-5420ce8f5792','2026-08-26 17:22:37.173346'),('a1efc611-a144-11f1-b413-c8f750589170','society_admin','900e5c4a-e749-4511-a4c7-92065d69cc7d','2026-08-26 17:22:37.173346'),('a1efc6ab-a144-11f1-b413-c8f750589170','society_admin','c08bdf56-9c13-4416-af29-245096a8248e','2026-08-26 17:22:37.173346'),('a1efc74b-a144-11f1-b413-c8f750589170','society_admin','1afe1a89-71d3-4a18-8278-8b2b754ece3b','2026-08-26 17:22:37.173346'),('a1efc824-a144-11f1-b413-c8f750589170','society_admin','5b889d51-dbc4-41ad-867b-78f1b828ffaf','2026-08-26 17:22:37.173346'),('a1efc8c7-a144-11f1-b413-c8f750589170','society_admin','f52f6733-62da-473b-9816-1e7b256051ff','2026-08-26 17:22:37.173346'),('a1efc966-a144-11f1-b413-c8f750589170','society_admin','fc5d2c8c-6b35-4b16-b3dc-a16cfeb54b66','2026-08-26 17:22:37.173346'),('a1efca16-a144-11f1-b413-c8f750589170','society_admin','7dffcda2-767a-43f1-9ae2-b81ec25e4be0','2026-08-26 17:22:37.173346'),('a1efcaad-a144-11f1-b413-c8f750589170','society_admin','f15b7ef4-3429-41e3-b0fc-032982cbec08','2026-08-26 17:22:37.173346'),('a1efcb4c-a144-11f1-b413-c8f750589170','society_admin','f2131c5c-bac9-4e11-85f5-18d6072f3cb3','2026-08-26 17:22:37.173346'),('a1efcbee-a144-11f1-b413-c8f750589170','society_admin','d10b0a73-7d53-4f72-97c3-c02253fe999f','2026-08-26 17:22:37.173346'),('a1efcc8d-a144-11f1-b413-c8f750589170','society_admin','8d1e449f-7b59-4f33-96fb-4a2f0e8bca78','2026-08-26 17:22:37.173346'),('a1efcd29-a144-11f1-b413-c8f750589170','society_admin','d89e91a5-2e68-4cb9-9f63-c4b07a112bd6','2026-08-26 17:22:37.173346'),('a1efcdc3-a144-11f1-b413-c8f750589170','society_admin','8347ee50-7239-43b0-82af-2d3e824c4136','2026-08-26 17:22:37.173346'),('a1efce5f-a144-11f1-b413-c8f750589170','society_admin','d0bf0903-d485-4ffa-aa57-7b1aa0253535','2026-08-26 17:22:37.173346'),('a1efcef8-a144-11f1-b413-c8f750589170','society_admin','b1a5efb9-b9b3-4648-88f7-dc9948e6b54d','2026-08-26 17:22:37.173346'),('a1efcf9a-a144-11f1-b413-c8f750589170','society_admin','467da8dc-3ca1-4185-9fcc-5fe3cf41ba7d','2026-08-26 17:22:37.173346'),('a1efd034-a144-11f1-b413-c8f750589170','society_admin','233152af-f062-47c6-b311-b1f4cb918352','2026-08-26 17:22:37.173346'),('a1efd0d2-a144-11f1-b413-c8f750589170','staff','b8b6f321-1c2d-47d2-b7e8-a95dfea20158','2026-08-26 17:22:37.173346'),('a1efd189-a144-11f1-b413-c8f750589170','staff','53e55b31-963c-492d-8db8-1c1070cb36a9','2026-08-26 17:22:37.173346'),('a1f0010d-a144-11f1-b413-c8f750589170','super_admin','01ab844a-68eb-407f-97d0-3485bfc6c3d1','2026-08-26 17:22:37.173346'),('a1f02b34-a144-11f1-b413-c8f750589170','super_admin','b8da60cd-f9dc-4161-9270-0e58c8fb6b3c','2026-08-26 17:22:37.173346'),('a1f02c8d-a144-11f1-b413-c8f750589170','super_admin','ebaf2d3d-1578-4c98-a981-a33771d5325a','2026-08-26 17:22:37.173346'),('a1f02d50-a144-11f1-b413-c8f750589170','super_admin','d4fafac0-9bf5-49a5-a3cc-6dad7e42bc2a','2026-08-26 17:22:37.173346'),('a1f02e0f-a144-11f1-b413-c8f750589170','super_admin','e95b20f0-3431-453d-a380-fa619107377d','2026-08-26 17:22:37.173346'),('a1f02ec4-a144-11f1-b413-c8f750589170','super_admin','22ca34fe-d979-41dc-a22c-a0cca05852d8','2026-08-26 17:22:37.173346'),('a1f02f7c-a144-11f1-b413-c8f750589170','super_admin','314f119a-ad3e-46aa-bdd5-59589160ba50','2026-08-26 17:22:37.173346'),('a1f03025-a144-11f1-b413-c8f750589170','super_admin','8f811277-6b4e-4660-a292-5a5c867e9e70','2026-08-26 17:22:37.173346'),('a1f030dd-a144-11f1-b413-c8f750589170','super_admin','ee62edf0-c59c-4ed6-a82c-1939cdef551c','2026-08-26 17:22:37.173346'),('a1f0319b-a144-11f1-b413-c8f750589170','super_admin','ce06e7dc-920a-499a-b15e-969c20583e31','2026-08-26 17:22:37.173346'),('a1f0324d-a144-11f1-b413-c8f750589170','super_admin','4d1e9ae8-a428-45a9-8bad-dab7080f535d','2026-08-26 17:22:37.173346'),('a1f032f9-a144-11f1-b413-c8f750589170','super_admin','986abaea-6eb6-4fcc-a417-a5b997013c33','2026-08-26 17:22:37.173346'),('a1f0339a-a144-11f1-b413-c8f750589170','super_admin','3d4a1653-7f6e-450f-b029-ab4454f1ef68','2026-08-26 17:22:37.173346'),('a1f034e7-a144-11f1-b413-c8f750589170','super_admin','acb870dd-361b-4abe-98fe-b1c852d06084','2026-08-26 17:22:37.173346'),('a1f035b6-a144-11f1-b413-c8f750589170','super_admin','5a938368-43b1-4af1-8663-d142ed3090bc','2026-08-26 17:22:37.173346'),('a1f0367c-a144-11f1-b413-c8f750589170','super_admin','a88806d3-65c2-4dd4-9084-7823a7f90fca','2026-08-26 17:22:37.173346'),('a1f03748-a144-11f1-b413-c8f750589170','super_admin','2117afbe-ea98-4281-9171-32cfec234eea','2026-08-26 17:22:37.173346'),('a1f0380c-a144-11f1-b413-c8f750589170','super_admin','3495b4cd-62b2-44b6-910a-6c4e4afcbb27','2026-08-26 17:22:37.173346'),('a1f038d5-a144-11f1-b413-c8f750589170','super_admin','68680eab-afda-4633-a464-d762235ad356','2026-08-26 17:22:37.173346'),('a1f06229-a144-11f1-b413-c8f750589170','super_admin','0f15db56-df7c-4db1-9d33-61840aea5bba','2026-08-26 17:22:37.173346'),('a1f06386-a144-11f1-b413-c8f750589170','super_admin','fee72a66-1e87-434f-86a4-060ebfd2cbe6','2026-08-26 17:22:37.173346'),('a1f0645b-a144-11f1-b413-c8f750589170','super_admin','6fe89fd1-6e33-4c83-9816-be2e4f34d695','2026-08-26 17:22:37.173346'),('a1f06509-a144-11f1-b413-c8f750589170','super_admin','c88250a3-ccec-4e88-943b-3702be19bddc','2026-08-26 17:22:37.173346'),('a1f065b8-a144-11f1-b413-c8f750589170','super_admin','7473c7b1-d2d5-4516-959f-3fc152e328f6','2026-08-26 17:22:37.173346'),('a1f06665-a144-11f1-b413-c8f750589170','super_admin','b4675316-e369-4b64-91d0-d6b577138d32','2026-08-26 17:22:37.173346'),('a1f06714-a144-11f1-b413-c8f750589170','super_admin','4ac4fc11-8724-4686-a8b7-0b70dfb81abd','2026-08-26 17:22:37.173346'),('a1f067bc-a144-11f1-b413-c8f750589170','super_admin','8e8eee99-fdae-42fe-a55f-516f490b3e0c','2026-08-26 17:22:37.173346'),('a1f06867-a144-11f1-b413-c8f750589170','super_admin','c68d9c7b-8321-4a22-92a8-95730507b7e5','2026-08-26 17:22:37.173346'),('a1f0691b-a144-11f1-b413-c8f750589170','super_admin','7b27ef10-20a5-45d6-9e69-ef2b3df41027','2026-08-26 17:22:37.173346'),('a1f069cd-a144-11f1-b413-c8f750589170','super_admin','c39fb2a8-258d-420d-bcb0-b26ae10cf819','2026-08-26 17:22:37.173346'),('a1f06a72-a144-11f1-b413-c8f750589170','super_admin','aac8cd6a-b450-4f23-a2f0-0bfd21d2fee6','2026-08-26 17:22:37.173346'),('a1f06be4-a144-11f1-b413-c8f750589170','super_admin','1fef4626-8603-45d1-a3dd-606f05024cfe','2026-08-26 17:22:37.173346'),('a1f06c93-a144-11f1-b413-c8f750589170','super_admin','767e36e4-03e3-4616-aedb-465cc06efdeb','2026-08-26 17:22:37.173346'),('a1f06d36-a144-11f1-b413-c8f750589170','super_admin','9bb6cab5-7e42-4f13-9e8b-2f686a565d84','2026-08-26 17:22:37.173346'),('a1f06de0-a144-11f1-b413-c8f750589170','super_admin','8ba7137d-80da-4533-a53e-639f666a68b0','2026-08-26 17:22:37.173346'),('a1f06e7e-a144-11f1-b413-c8f750589170','super_admin','c3a6b0d1-d2b5-4412-a281-358c2deca7af','2026-08-26 17:22:37.173346'),('a1f06f2a-a144-11f1-b413-c8f750589170','super_admin','660d4def-e982-468d-8bbb-02549d5c3b69','2026-08-26 17:22:37.173346'),('a1f06fcc-a144-11f1-b413-c8f750589170','super_admin','0ab1cd73-feca-4ce1-b29f-4336f8346668','2026-08-26 17:22:37.173346'),('a1f07078-a144-11f1-b413-c8f750589170','super_admin','b94db2b2-aae6-4413-99cc-608d61cf331b','2026-08-26 17:22:37.173346'),('a1f0711a-a144-11f1-b413-c8f750589170','super_admin','b973a948-1d7a-43af-9858-597805074f3a','2026-08-26 17:22:37.173346'),('a1f071c4-a144-11f1-b413-c8f750589170','super_admin','0c6eed18-ba1d-4cf5-9adf-efa15433ca2c','2026-08-26 17:22:37.173346'),('a1f07268-a144-11f1-b413-c8f750589170','super_admin','93d641c0-e4cc-43e8-b45d-989ad1f9bd64','2026-08-26 17:22:37.173346'),('a1f07307-a144-11f1-b413-c8f750589170','super_admin','1e12eb15-65dd-44fc-a317-54843565577a','2026-08-26 17:22:37.173346'),('a1f073b8-a144-11f1-b413-c8f750589170','super_admin','713fc57e-6614-4fae-b53e-e70291c27b7a','2026-08-26 17:22:37.173346'),('a1f0745d-a144-11f1-b413-c8f750589170','super_admin','b8b6f321-1c2d-47d2-b7e8-a95dfea20158','2026-08-26 17:22:37.173346'),('a1f0756e-a144-11f1-b413-c8f750589170','super_admin','a0c2dd5c-f75d-45f4-bec0-e682973a38db','2026-08-26 17:22:37.173346'),('a1f07613-a144-11f1-b413-c8f750589170','super_admin','840f3aee-de90-4536-8c59-fdd930987536','2026-08-26 17:22:37.173346'),('a1f076be-a144-11f1-b413-c8f750589170','super_admin','40001dbc-16ac-433c-b4d9-57a39eda7d66','2026-08-26 17:22:37.173346'),('a1f0775a-a144-11f1-b413-c8f750589170','super_admin','db0cf432-7cba-41d3-9f5a-546f1eb996d8','2026-08-26 17:22:37.173346'),('a1f077fe-a144-11f1-b413-c8f750589170','super_admin','3dfd0c54-084a-4438-8eec-76cf14d8caf9','2026-08-26 17:22:37.173346'),('a1f0789c-a144-11f1-b413-c8f750589170','super_admin','5d74e39d-3dd8-46fc-a4c4-58cbde4fa31c','2026-08-26 17:22:37.173346'),('a1f07938-a144-11f1-b413-c8f750589170','super_admin','4842de59-1fe3-4229-8a25-362464c9e636','2026-08-26 17:22:37.173346'),('a1f079e2-a144-11f1-b413-c8f750589170','super_admin','49ba95f5-66f1-4ef0-9096-34841f2c808d','2026-08-26 17:22:37.173346'),('a1f07a82-a144-11f1-b413-c8f750589170','super_admin','57c76405-50f1-4004-998e-a0861f25ded6','2026-08-26 17:22:37.173346'),('a1f07b21-a144-11f1-b413-c8f750589170','super_admin','b04ff72a-82cb-444d-89bc-52650f842e88','2026-08-26 17:22:37.173346'),('a1f07c63-a144-11f1-b413-c8f750589170','super_admin','bcc73519-a98e-4701-81ed-aa5b6db67d1e','2026-08-26 17:22:37.173346'),('a1f07d25-a144-11f1-b413-c8f750589170','super_admin','eedd10a7-5f4a-45a9-906a-301d0fc85aae','2026-08-26 17:22:37.173346'),('a1f07de3-a144-11f1-b413-c8f750589170','super_admin','0dbecbd2-5993-4733-8167-f0fc664c6270','2026-08-26 17:22:37.173346'),('a1f07e8d-a144-11f1-b413-c8f750589170','super_admin','76a67e79-a812-46c3-8daa-1bf1cf587c80','2026-08-26 17:22:37.173346'),('a1f07f2d-a144-11f1-b413-c8f750589170','super_admin','25d4e32e-86bc-442f-a472-d84cf0d06069','2026-08-26 17:22:37.173346'),('a1f07fe6-a144-11f1-b413-c8f750589170','super_admin','502b841d-e126-4fcc-8238-9cb2686872de','2026-08-26 17:22:37.173346'),('a1f0a83b-a144-11f1-b413-c8f750589170','super_admin','5dab83b1-ccda-4dac-8eef-f80b613c4cc3','2026-08-26 17:22:37.173346'),('a1f0aa21-a144-11f1-b413-c8f750589170','super_admin','2f89568b-0d4c-4981-8959-3d3ef34021ba','2026-08-26 17:22:37.173346'),('a1f0aaf0-a144-11f1-b413-c8f750589170','super_admin','b3b58b74-6703-488b-9701-ff558555e08f','2026-08-26 17:22:37.173346'),('a1f0acb8-a144-11f1-b413-c8f750589170','super_admin','f8bc6198-2d76-496e-9153-fc90e2d85cd2','2026-08-26 17:22:37.173346'),('a1f0add0-a144-11f1-b413-c8f750589170','super_admin','53790226-73dc-4c83-9465-e29e31587506','2026-08-26 17:22:37.173346'),('a1f0ae7b-a144-11f1-b413-c8f750589170','super_admin','80937b57-0214-44d9-915b-5a8d9bb3ed65','2026-08-26 17:22:37.173346'),('a1f0af47-a144-11f1-b413-c8f750589170','super_admin','78fa81c8-8f67-4099-bd68-c0b6616dffd4','2026-08-26 17:22:37.173346'),('a1f0b00a-a144-11f1-b413-c8f750589170','super_admin','e905b604-15e3-4035-b847-0e2c80374433','2026-08-26 17:22:37.173346'),('a1f0b0e3-a144-11f1-b413-c8f750589170','super_admin','f47c0d6f-68ea-4d24-b129-0ac269f002c8','2026-08-26 17:22:37.173346'),('a1f0e060-a144-11f1-b413-c8f750589170','super_admin','7c84f92e-cfa1-476d-9139-ded7d37f514d','2026-08-26 17:22:37.173346'),('a1f0e1f8-a144-11f1-b413-c8f750589170','super_admin','b3c1d425-ebf2-473c-afb0-6f8714716d1d','2026-08-26 17:22:37.173346'),('a1f0e2d0-a144-11f1-b413-c8f750589170','super_admin','98cf0341-d170-418a-94a2-11388d702f96','2026-08-26 17:22:37.173346'),('a1f0e391-a144-11f1-b413-c8f750589170','super_admin','13f2d1c4-41db-4663-8e5f-23db9226db7a','2026-08-26 17:22:37.173346'),('a1f0e460-a144-11f1-b413-c8f750589170','super_admin','77db1609-c8cd-4eec-a26e-5f1c0cc488b3','2026-08-26 17:22:37.173346'),('a1f0e50e-a144-11f1-b413-c8f750589170','super_admin','af5020d1-c660-4337-928f-544478d71fd0','2026-08-26 17:22:37.173346'),('a1f0e5cc-a144-11f1-b413-c8f750589170','super_admin','0e880c3a-b7f8-4014-8788-72aec2ce828e','2026-08-26 17:22:37.173346'),('a1f0e688-a144-11f1-b413-c8f750589170','super_admin','088ee251-c3e9-4e88-8921-090772e9265a','2026-08-26 17:22:37.173346'),('a1f0e738-a144-11f1-b413-c8f750589170','super_admin','e058c1f9-35c7-4be8-a229-73e6f7210718','2026-08-26 17:22:37.173346'),('a1f0e7ea-a144-11f1-b413-c8f750589170','super_admin','472bef7c-2b54-438f-8b7a-253d1a6dab88','2026-08-26 17:22:37.173346'),('a1f0e898-a144-11f1-b413-c8f750589170','super_admin','53e55b31-963c-492d-8db8-1c1070cb36a9','2026-08-26 17:22:37.173346'),('a1f0e948-a144-11f1-b413-c8f750589170','super_admin','a459ec6f-d146-4a49-a39b-3b384e07a88e','2026-08-26 17:22:37.173346'),('a1f0ea0e-a144-11f1-b413-c8f750589170','super_admin','2cab6c4f-b3a1-43f7-92e0-ba3c1b7ba791','2026-08-26 17:22:37.173346'),('a1f0eaba-a144-11f1-b413-c8f750589170','super_admin','9fd782e7-4e34-4914-9911-b7817957dddc','2026-08-26 17:22:37.173346'),('a1f0eb67-a144-11f1-b413-c8f750589170','super_admin','362ad0e8-9b46-4580-95d0-eed7eec2cd5f','2026-08-26 17:22:37.173346'),('a1f0ec1b-a144-11f1-b413-c8f750589170','super_admin','a1d3a10a-08fb-4718-943f-aa651a2407d2','2026-08-26 17:22:37.173346'),('a1f0ecc7-a144-11f1-b413-c8f750589170','super_admin','0a1124a5-50c5-45c6-8ca1-0acb04187c04','2026-08-26 17:22:37.173346'),('a1f0ed71-a144-11f1-b413-c8f750589170','super_admin','ec8d4c69-c5ac-4ddd-b099-42a027956c48','2026-08-26 17:22:37.173346'),('a1f0ee21-a144-11f1-b413-c8f750589170','super_admin','9f1eeeda-d5c3-4865-85f8-a775ca442a74','2026-08-26 17:22:37.173346'),('a1f0eeca-a144-11f1-b413-c8f750589170','super_admin','f708a3c9-5e45-42e8-a864-468210048e5a','2026-08-26 17:22:37.173346'),('a1f0ef80-a144-11f1-b413-c8f750589170','super_admin','392e3b94-93b9-4492-9856-f111498e542e','2026-08-26 17:22:37.173346'),('a1f0f02c-a144-11f1-b413-c8f750589170','super_admin','e06905e8-df53-499f-b104-1292ae7f2d4a','2026-08-26 17:22:37.173346'),('a1f0f0da-a144-11f1-b413-c8f750589170','super_admin','3bee3ed4-d5c2-42e6-b1d9-f35b2704e446','2026-08-26 17:22:37.173346'),('a1f0f180-a144-11f1-b413-c8f750589170','super_admin','7dca197b-be2f-425f-b989-61c63c83b102','2026-08-26 17:22:37.173346'),('a1f0f225-a144-11f1-b413-c8f750589170','super_admin','c1424b6f-e6cc-4a6d-975f-0ad8c5b8dd05','2026-08-26 17:22:37.173346'),('a1f0f2c7-a144-11f1-b413-c8f750589170','super_admin','6134d6c4-fc44-4e58-9472-0bf30b52d744','2026-08-26 17:22:37.173346'),('a1f0f36f-a144-11f1-b413-c8f750589170','super_admin','17078624-7300-4bf6-b648-1df9d78f3a3e','2026-08-26 17:22:37.173346'),('a1f0f419-a144-11f1-b413-c8f750589170','super_admin','f895c329-a269-45ea-9df4-4a07eb55e4d1','2026-08-26 17:22:37.173346'),('a1f0f4d2-a144-11f1-b413-c8f750589170','super_admin','6bcf57bf-c755-491a-a420-151ef18e55d7','2026-08-26 17:22:37.173346'),('a1f0f578-a144-11f1-b413-c8f750589170','super_admin','dd0d81e3-438b-406e-9609-44fd7dad67b6','2026-08-26 17:22:37.173346'),('a1f0f61e-a144-11f1-b413-c8f750589170','super_admin','1fba2cf9-a155-40cb-96fa-3ed454b48f57','2026-08-26 17:22:37.173346'),('a1f0f6d0-a144-11f1-b413-c8f750589170','super_admin','01130785-96e7-453e-b21a-d30ba8bbb1d7','2026-08-26 17:22:37.173346'),('a1f0f80b-a144-11f1-b413-c8f750589170','super_admin','7155a50f-7112-4b4b-9f6a-4a093c08d9fd','2026-08-26 17:22:37.173346'),('a1f0f8d1-a144-11f1-b413-c8f750589170','super_admin','478e50da-d958-4145-960e-e16a8dcdf8d2','2026-08-26 17:22:37.173346'),('a1f0f99a-a144-11f1-b413-c8f750589170','super_admin','6c25a34d-d4df-4665-8135-c58cf3034464','2026-08-26 17:22:37.173346'),('a1f0fa54-a144-11f1-b413-c8f750589170','super_admin','2ef7af2a-cec4-44a2-8ede-0ddd927e7922','2026-08-26 17:22:37.173346'),('a1f0fb22-a144-11f1-b413-c8f750589170','super_admin','3262cfb3-8797-4876-aa58-67d209604664','2026-08-26 17:22:37.173346'),('a1f0fbea-a144-11f1-b413-c8f750589170','super_admin','87f67e8d-4d16-4f31-953c-93de50650c30','2026-08-26 17:22:37.173346'),('a1f1281a-a144-11f1-b413-c8f750589170','super_admin','175250f1-7949-4938-857a-ffb93aeef420','2026-08-26 17:22:37.173346'),('a1f12975-a144-11f1-b413-c8f750589170','super_admin','7da16b7e-d5e0-40c0-9e4e-3ac205056735','2026-08-26 17:22:37.173346'),('a1f12a39-a144-11f1-b413-c8f750589170','super_admin','c21e61f3-1a8f-404e-b410-499a0651408b','2026-08-26 17:22:37.173346'),('a1f12af3-a144-11f1-b413-c8f750589170','super_admin','89681be8-ff24-431c-83cb-32ccd1556985','2026-08-26 17:22:37.173346'),('a1f12ba3-a144-11f1-b413-c8f750589170','super_admin','722f2dbc-0940-4c66-baa9-5b9b820b803c','2026-08-26 17:22:37.173346'),('a1f12c51-a144-11f1-b413-c8f750589170','super_admin','3f0160ec-0cb0-471d-9383-86ac80aa3748','2026-08-26 17:22:37.173346'),('a1f12cf7-a144-11f1-b413-c8f750589170','super_admin','6629b91e-e327-4c69-8179-f3ce6bddfe01','2026-08-26 17:22:37.173346'),('a1f12d9f-a144-11f1-b413-c8f750589170','super_admin','403c7447-e3be-4768-8df2-c387842bfb21','2026-08-26 17:22:37.173346'),('a1f12e41-a144-11f1-b413-c8f750589170','super_admin','d6a2bacc-f965-4203-bf3d-137a127c047a','2026-08-26 17:22:37.173346'),('a1f12eea-a144-11f1-b413-c8f750589170','super_admin','4dfcf8a2-bf09-4eaa-a511-6029fa08083b','2026-08-26 17:22:37.173346'),('a1f12f92-a144-11f1-b413-c8f750589170','super_admin','3397f1b4-9e5b-4610-a133-7cab3385b18a','2026-08-26 17:22:37.173346'),('a1f13044-a144-11f1-b413-c8f750589170','super_admin','029e009c-ddf3-4d33-8d9b-e9aa32d2eaf8','2026-08-26 17:22:37.173346'),('a1f130ef-a144-11f1-b413-c8f750589170','super_admin','5a8b129a-9a4b-4dc3-a408-94b06d1544a8','2026-08-26 17:22:37.173346'),('a1f1319d-a144-11f1-b413-c8f750589170','super_admin','80f4adee-c30d-466d-8831-c89a963858e7','2026-08-26 17:22:37.173346'),('a1f13245-a144-11f1-b413-c8f750589170','super_admin','4083d126-bba2-420e-9fe5-41894922b3b4','2026-08-26 17:22:37.173346'),('a1f132f2-a144-11f1-b413-c8f750589170','super_admin','6e9d801d-ca79-4835-a628-97ccd19d1398','2026-08-26 17:22:37.173346'),('a1f1339d-a144-11f1-b413-c8f750589170','super_admin','ebcef85a-8b3c-4aec-8c94-4b22ade67d68','2026-08-26 17:22:37.173346'),('a1f1344c-a144-11f1-b413-c8f750589170','super_admin','45f18315-e319-47ee-b95f-a3d7101e6198','2026-08-26 17:22:37.173346'),('a1f134fa-a144-11f1-b413-c8f750589170','super_admin','54fe97de-ff19-4c9c-8641-fab4212b9afc','2026-08-26 17:22:37.173346'),('a1f135a0-a144-11f1-b413-c8f750589170','super_admin','6c1b9258-a72d-41c6-912e-94cd672bdcb0','2026-08-26 17:22:37.173346'),('a1f1366f-a144-11f1-b413-c8f750589170','super_admin','9ceae188-8a0f-40fc-8232-9f0dc22aa28e','2026-08-26 17:22:37.173346'),('a1f13725-a144-11f1-b413-c8f750589170','super_admin','aea58bf1-7b13-49ef-940a-b6c7a4d2fa58','2026-08-26 17:22:37.173346'),('a1f137de-a144-11f1-b413-c8f750589170','super_admin','3c2e76b1-1782-4814-ae7b-43ca6ac77192','2026-08-26 17:22:37.173346'),('a1f13890-a144-11f1-b413-c8f750589170','super_admin','aaf46829-17db-43af-b1b3-f1509b25ada6','2026-08-26 17:22:37.173346'),('a1f139d9-a144-11f1-b413-c8f750589170','super_admin','6d1eb1eb-2e79-4143-b9ae-a0254a45d684','2026-08-26 17:22:37.173346'),('a1f13ad2-a144-11f1-b413-c8f750589170','super_admin','2c6a4c50-20af-423b-a8d7-d3d7c8ffe334','2026-08-26 17:22:37.173346'),('a1f13bda-a144-11f1-b413-c8f750589170','super_admin','822af14e-62b9-4c94-8004-c111979cb4c1','2026-08-26 17:22:37.173346'),('a1f13dec-a144-11f1-b413-c8f750589170','super_admin','7cc189fb-f8c8-43fd-9e50-ab352027ec1e','2026-08-26 17:22:37.173346'),('a1f16636-a144-11f1-b413-c8f750589170','super_admin','cb355585-a925-4b09-a3cf-4f522ace953f','2026-08-26 17:22:37.173346'),('a1f167c3-a144-11f1-b413-c8f750589170','super_admin','09629827-9ee6-44c4-9915-dc69ee9a5261','2026-08-26 17:22:37.173346'),('a1f168b1-a144-11f1-b413-c8f750589170','super_admin','b6adfbcc-9335-43bb-a480-e22165b8f8a7','2026-08-26 17:22:37.173346'),('a1f16974-a144-11f1-b413-c8f750589170','super_admin','58c29054-9b31-44ae-bd59-70b030bf3e2d','2026-08-26 17:22:37.173346'),('a1f16a42-a144-11f1-b413-c8f750589170','super_admin','6ff9cae8-8509-4b0d-ab97-44882d9f8e98','2026-08-26 17:22:37.173346'),('a1f16afd-a144-11f1-b413-c8f750589170','super_admin','818bbb56-87f9-4091-8ce8-a92c0b925d82','2026-08-26 17:22:37.173346'),('a1f16bce-a144-11f1-b413-c8f750589170','super_admin','8b0e93d4-d73f-4129-a43d-d27fd98b3c14','2026-08-26 17:22:37.173346'),('a1f16c91-a144-11f1-b413-c8f750589170','super_admin','d10d084f-7f36-4ed1-8398-0707af2e0658','2026-08-26 17:22:37.173346'),('a1f16d5d-a144-11f1-b413-c8f750589170','super_admin','91ffefd3-8db9-4857-8c6c-5420ce8f5792','2026-08-26 17:22:37.173346'),('a1f16e0e-a144-11f1-b413-c8f750589170','super_admin','900e5c4a-e749-4511-a4c7-92065d69cc7d','2026-08-26 17:22:37.173346'),('a1f16eb1-a144-11f1-b413-c8f750589170','super_admin','c08bdf56-9c13-4416-af29-245096a8248e','2026-08-26 17:22:37.173346'),('a1f16f59-a144-11f1-b413-c8f750589170','super_admin','1afe1a89-71d3-4a18-8278-8b2b754ece3b','2026-08-26 17:22:37.173346'),('a1f17010-a144-11f1-b413-c8f750589170','super_admin','5b889d51-dbc4-41ad-867b-78f1b828ffaf','2026-08-26 17:22:37.173346'),('a1f170ac-a144-11f1-b413-c8f750589170','super_admin','f52f6733-62da-473b-9816-1e7b256051ff','2026-08-26 17:22:37.173346'),('a1f17155-a144-11f1-b413-c8f750589170','super_admin','fc5d2c8c-6b35-4b16-b3dc-a16cfeb54b66','2026-08-26 17:22:37.173346'),('a1f17208-a144-11f1-b413-c8f750589170','super_admin','7dffcda2-767a-43f1-9ae2-b81ec25e4be0','2026-08-26 17:22:37.173346'),('a1f172b5-a144-11f1-b413-c8f750589170','super_admin','f15b7ef4-3429-41e3-b0fc-032982cbec08','2026-08-26 17:22:37.173346'),('a1f1735a-a144-11f1-b413-c8f750589170','super_admin','f2131c5c-bac9-4e11-85f5-18d6072f3cb3','2026-08-26 17:22:37.173346'),('a1f17590-a144-11f1-b413-c8f750589170','super_admin','d10b0a73-7d53-4f72-97c3-c02253fe999f','2026-08-26 17:22:37.173346'),('a1f1765f-a144-11f1-b413-c8f750589170','super_admin','8d1e449f-7b59-4f33-96fb-4a2f0e8bca78','2026-08-26 17:22:37.173346'),('a1f177a9-a144-11f1-b413-c8f750589170','super_admin','d89e91a5-2e68-4cb9-9f63-c4b07a112bd6','2026-08-26 17:22:37.173346'),('a1f1785d-a144-11f1-b413-c8f750589170','super_admin','8347ee50-7239-43b0-82af-2d3e824c4136','2026-08-26 17:22:37.173346'),('a1f178fe-a144-11f1-b413-c8f750589170','super_admin','d0bf0903-d485-4ffa-aa57-7b1aa0253535','2026-08-26 17:22:37.173346'),('a1f17999-a144-11f1-b413-c8f750589170','super_admin','b1a5efb9-b9b3-4648-88f7-dc9948e6b54d','2026-08-26 17:22:37.173346'),('a1f17a32-a144-11f1-b413-c8f750589170','super_admin','467da8dc-3ca1-4185-9fcc-5fe3cf41ba7d','2026-08-26 17:22:37.173346'),('a1f17b86-a144-11f1-b413-c8f750589170','super_admin','233152af-f062-47c6-b311-b1f4cb918352','2026-08-26 17:22:37.173346'),('f6f4a13e-1cc1-4163-b6c8-d8c527af4909','society_admin','b8b6f321-1c2d-47d2-b7e8-a95dfea20158','2026-08-26 17:59:28.034534');
/*!40000 ALTER TABLE `role_permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `code` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `is_system` tinyint(1) NOT NULL DEFAULT '0',
  `sort_order` int NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `roles`
--

LOCK TABLES `roles` WRITE;
/*!40000 ALTER TABLE `roles` DISABLE KEYS */;
INSERT INTO `roles` VALUES ('accountant','Accountant','Accounting, cash book, ledgers and reports',1,4,'2026-08-26 05:19:37.262873'),('cashier','Cashier','Deposits, withdrawals, receipts and cash operations',1,6,'2026-08-26 05:19:37.262873'),('loan_officer','Loan Officer','Loan applications, approvals and collections',1,5,'2026-08-26 05:19:37.262873'),('manager','Manager','Operational and financial management',1,3,'2026-08-26 05:19:37.262873'),('society_admin','Society Admin','Society configuration and management',1,2,'2026-08-26 05:19:37.262873'),('staff','Staff','Limited access to assigned modules',1,7,'2026-08-26 05:19:37.262873'),('super_admin','Super Admin','Full unrestricted system access',1,1,'2026-08-26 05:19:37.262873');
/*!40000 ALTER TABLE `roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `savings_accounts`
--

DROP TABLE IF EXISTS `savings_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `savings_accounts` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `account_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `balance` decimal(18,2) NOT NULL DEFAULT '0.00',
  `interest_rate` decimal(6,3) NOT NULL DEFAULT '0.000',
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `opened_date` date NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_savings_accounts_number` (`account_number`),
  KEY `ix_savings_accounts_member` (`member_id`),
  CONSTRAINT `fk_savings_accounts_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `savings_accounts`
--

LOCK TABLES `savings_accounts` WRITE;
/*!40000 ALTER TABLE `savings_accounts` DISABLE KEYS */;
INSERT INTO `savings_accounts` VALUES ('848de93a-a37c-46c8-8e06-db749e46f52d','614740ae-7c97-4498-9682-53129977163b','SB-000001',500.00,4.000,'active','2026-08-26','2026-08-26 17:26:16.477208','2026-08-26 17:26:16.493917'),('c78cecc2-53ba-4453-a68a-cb962c38bb67','1685c4e1-ec82-43cb-bbe7-8159e057fb91','SB-000002',10000.00,4.000,'active','2026-08-28','2026-08-28 17:47:47.419511','2026-08-28 17:47:47.430497');
/*!40000 ALTER TABLE `savings_accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `savings_transactions`
--

DROP TABLE IF EXISTS `savings_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `savings_transactions` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `savings_account_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `txn_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `receipt_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `txn_type` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(18,2) NOT NULL,
  `balance_after` decimal(18,2) NOT NULL,
  `payment_mode` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cash',
  `counterparty_account_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `txn_date` date NOT NULL,
  `narration` text COLLATE utf8mb4_unicode_ci,
  `journal_entry_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `is_reversed` tinyint(1) NOT NULL DEFAULT '0',
  `reversal_of` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reversed_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reversed_at` datetime(6) DEFAULT NULL,
  `reversal_reason` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_savings_txn_number` (`society_id`,`txn_number`),
  KEY `ix_savings_txn_account` (`savings_account_id`),
  KEY `ix_savings_txn_member` (`member_id`),
  KEY `ix_savings_txn_date` (`txn_date`),
  KEY `ix_savings_txn_reversal` (`reversal_of`),
  KEY `ix_savings_txn_journal` (`journal_entry_id`),
  KEY `ix_savings_txn_cparty` (`counterparty_account_id`),
  CONSTRAINT `fk_savings_txn_account` FOREIGN KEY (`savings_account_id`) REFERENCES `savings_accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_savings_txn_cparty` FOREIGN KEY (`counterparty_account_id`) REFERENCES `savings_accounts` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_savings_txn_journal` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_savings_txn_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`),
  CONSTRAINT `fk_savings_txn_reversal` FOREIGN KEY (`reversal_of`) REFERENCES `savings_transactions` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_savings_txn_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `savings_transactions`
--

LOCK TABLES `savings_transactions` WRITE;
/*!40000 ALTER TABLE `savings_transactions` DISABLE KEYS */;
INSERT INTO `savings_transactions` VALUES ('0c3bf5da-1018-40da-94d4-66a90f1a1f27','11111111-1111-1111-1111-111111111111','c78cecc2-53ba-4453-a68a-cb962c38bb67','1685c4e1-ec82-43cb-bbe7-8159e057fb91','STR/000002','RCP-000003','deposit',10000.00,10000.00,'cash',NULL,'2026-08-28','Opening deposit','78efe85a-9613-44b5-b323-871b20981168','cf376f33-9755-42f2-8280-f50a077f248a','2026-08-28 17:47:47.431403',0,NULL,NULL,NULL,NULL),('14ceadf8-2226-4448-9ff9-79583e1ff969','11111111-1111-1111-1111-111111111111','848de93a-a37c-46c8-8e06-db749e46f52d','614740ae-7c97-4498-9682-53129977163b','STR/000001','RCP-000001','deposit',500.00,500.00,'cash',NULL,'2026-08-26','Opening deposit','4b18503c-bc79-46bd-b1a1-ea1e51372363','00000000-0000-4000-8000-000000000001','2026-08-26 17:26:16.498294',0,NULL,NULL,NULL,NULL);
/*!40000 ALTER TABLE `savings_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `share_accounts`
--

DROP TABLE IF EXISTS `share_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `share_accounts` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `account_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `shares_count` int NOT NULL DEFAULT '0',
  `share_value` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `opened_date` date NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_share_accounts_number` (`account_number`),
  KEY `ix_share_accounts_member` (`member_id`),
  CONSTRAINT `fk_share_accounts_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `share_accounts`
--

LOCK TABLES `share_accounts` WRITE;
/*!40000 ALTER TABLE `share_accounts` DISABLE KEYS */;
/*!40000 ALTER TABLE `share_accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `share_certificates`
--

DROP TABLE IF EXISTS `share_certificates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `share_certificates` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `share_account_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `certificate_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `shares_from` int NOT NULL,
  `shares_to` int NOT NULL,
  `shares_count` int NOT NULL,
  `face_value` decimal(18,2) NOT NULL,
  `total_value` decimal(18,2) NOT NULL,
  `issued_date` date NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `transaction_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_share_cert_number` (`society_id`,`certificate_number`),
  KEY `ix_share_cert_member` (`member_id`),
  KEY `ix_share_cert_account` (`share_account_id`),
  KEY `ix_share_cert_txn` (`transaction_id`),
  CONSTRAINT `fk_share_cert_account` FOREIGN KEY (`share_account_id`) REFERENCES `share_accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_share_cert_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_share_cert_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_share_cert_txn` FOREIGN KEY (`transaction_id`) REFERENCES `share_transactions` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `share_certificates`
--

LOCK TABLES `share_certificates` WRITE;
/*!40000 ALTER TABLE `share_certificates` DISABLE KEYS */;
/*!40000 ALTER TABLE `share_certificates` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `share_transactions`
--

DROP TABLE IF EXISTS `share_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `share_transactions` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `share_account_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `member_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `txn_number` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `receipt_number` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `txn_type` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `shares_count` int NOT NULL,
  `share_value` decimal(18,2) NOT NULL,
  `amount` decimal(18,2) NOT NULL,
  `balance_shares` int NOT NULL DEFAULT '0',
  `payment_mode` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cash',
  `counterparty_member_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `txn_date` date NOT NULL,
  `remarks` text COLLATE utf8mb4_unicode_ci,
  `journal_entry_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `is_reversed` tinyint(1) NOT NULL DEFAULT '0',
  `reversal_of` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reversed_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reversed_at` datetime(6) DEFAULT NULL,
  `reversal_reason` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  KEY `ix_share_txn_member` (`member_id`),
  KEY `ix_share_txn_date` (`txn_date`),
  KEY `ix_share_txn_account` (`share_account_id`),
  KEY `ix_share_txn_reversal` (`reversal_of`),
  KEY `ix_share_txn_journal` (`journal_entry_id`),
  KEY `ix_share_txn_counterparty` (`counterparty_member_id`),
  KEY `fk_share_txn_society` (`society_id`),
  CONSTRAINT `fk_share_txn_account` FOREIGN KEY (`share_account_id`) REFERENCES `share_accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_share_txn_cparty` FOREIGN KEY (`counterparty_member_id`) REFERENCES `members` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_share_txn_journal` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_share_txn_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`),
  CONSTRAINT `fk_share_txn_reversal` FOREIGN KEY (`reversal_of`) REFERENCES `share_transactions` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_share_txn_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `share_transactions`
--

LOCK TABLES `share_transactions` WRITE;
/*!40000 ALTER TABLE `share_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `share_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `societies`
--

DROP TABLE IF EXISTS `societies`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `societies` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `registration_number` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `registration_date` date DEFAULT NULL,
  `address` text COLLATE utf8mb4_unicode_ci,
  `city` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `district` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `state` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pincode` varchar(12) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `contact_number` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(190) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pan` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gstin` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `logo_url` text COLLATE utf8mb4_unicode_ci,
  `financial_year_start` date DEFAULT NULL,
  `financial_year_end` date DEFAULT NULL,
  `working_days` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `holidays` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `interest_config` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_societies_registration_number` (`registration_number`),
  CONSTRAINT `societies_chk_1` CHECK (json_valid(`working_days`)),
  CONSTRAINT `societies_chk_2` CHECK (json_valid(`holidays`)),
  CONSTRAINT `societies_chk_3` CHECK (json_valid(`interest_config`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `societies`
--

LOCK TABLES `societies` WRITE;
/*!40000 ALTER TABLE `societies` DISABLE KEYS */;
INSERT INTO `societies` VALUES ('11111111-1111-1111-1111-111111111111','Sri Sai Mutually Aided Thrift & Credit Co-operative Society Ltd.','MACS/2016/AP/0472','2016-06-14','2-14/7, Gandhi Road, Beside Union Bank','Vijayawada','NTR','Andhra Pradesh','520002','+91 866 245 7788','contact@srisaimacs-demo.in','AABCS1429J','37AABCS1429J1ZP',NULL,'2026-04-01','2027-03-31','[\"Mon\",\"Tue\",\"Wed\",\"Thu\",\"Fri\",\"Sat\"]','[]','{\"fd_rate\":8.5,\"rd_rate\":7.5,\"loan_rate\":14,\"penalty_rate\":2,\"savings_rate\":4}',1,'2026-08-26 05:19:37.262873','2026-08-26 08:59:06.064127');
/*!40000 ALTER TABLE `societies` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `system_settings`
--

DROP TABLE IF EXISTS `system_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `system_settings` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `setting_key` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `setting_value` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_system_settings` (`society_id`,`setting_key`),
  CONSTRAINT `fk_system_settings_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE,
  CONSTRAINT `system_settings_chk_1` CHECK (json_valid(`setting_value`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `system_settings`
--

LOCK TABLES `system_settings` WRITE;
/*!40000 ALTER TABLE `system_settings` DISABLE KEYS */;
INSERT INTO `system_settings` VALUES ('5b0b8201-023d-4800-8f0b-1557042dcce2','11111111-1111-1111-1111-111111111111','security','{\"lockout_minutes\":15,\"max_failed_logins\":5,\"allow_backdated_txn\":false}','2026-08-26 05:19:37.262873','2026-08-26 05:19:37.262873'),('b577996b-be9a-4595-bd64-123921a5c61c','11111111-1111-1111-1111-111111111111','members','{\"allow_multiple_nominees\":true,\"require_kyc_on_registration\":false}','2026-08-26 05:19:37.262873','2026-08-26 05:19:37.262873');
/*!40000 ALTER TABLE `system_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_roles`
--

DROP TABLE IF EXISTS `user_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_roles` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `role_code` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_roles` (`user_id`,`role_code`),
  KEY `ix_user_roles_role` (`role_code`),
  KEY `fk_user_roles_society` (`society_id`),
  CONSTRAINT `fk_user_roles_role` FOREIGN KEY (`role_code`) REFERENCES `roles` (`code`) ON DELETE CASCADE,
  CONSTRAINT `fk_user_roles_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_user_roles_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_roles`
--

LOCK TABLES `user_roles` WRITE;
/*!40000 ALTER TABLE `user_roles` DISABLE KEYS */;
INSERT INTO `user_roles` VALUES ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','super_admin','11111111-1111-1111-1111-111111111111','2026-08-26 17:22:37.728277'),('2b9debf5-4727-4153-a1e5-474e5aca89c9','cf376f33-9755-42f2-8280-f50a077f248a','super_admin',NULL,'2026-08-26 17:28:01.752003'),('3abbfcc1-ef44-4bfc-aacf-572369f862cd','cf376f33-9755-42f2-8280-f50a077f248a','loan_officer',NULL,'2026-08-26 17:47:57.587472'),('4240ed5b-abc4-462a-b057-896fb479a42f','cf376f33-9755-42f2-8280-f50a077f248a','staff',NULL,'2026-08-26 17:47:59.682875'),('7c0942e7-4841-475e-bed5-05fbb275ee06','cf376f33-9755-42f2-8280-f50a077f248a','accountant',NULL,'2026-08-26 17:47:56.442366'),('7e0497ad-4b14-41fa-8c63-4838104e0bca','cf376f33-9755-42f2-8280-f50a077f248a','cashier',NULL,'2026-08-26 17:47:58.683361'),('bf0356b4-25e9-4b16-9b2f-eb8e535fd1f6','cf376f33-9755-42f2-8280-f50a077f248a','society_admin',NULL,'2026-08-26 17:47:53.898872'),('eef11473-9ff1-4244-a596-99bf9d89bf99','cf376f33-9755-42f2-8280-f50a077f248a','manager',NULL,'2026-08-26 17:47:55.334099');
/*!40000 ALTER TABLE `user_roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `society_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `branch_id` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `full_name` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `email` varchar(190) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `must_change_password` tinyint(1) NOT NULL DEFAULT '0',
  `failed_login_attempts` int NOT NULL DEFAULT '0',
  `locked_until` datetime(6) DEFAULT NULL,
  `last_login_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `ix_users_society` (`society_id`),
  KEY `fk_users_branch` (`branch_id`),
  CONSTRAINT `fk_users_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_users_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES ('00000000-0000-4000-8000-000000000001','11111111-1111-1111-1111-111111111111',NULL,'System Administrator','admin@society.local',NULL,'$2a$10$uA3Lq6mYvscuAnq7/TUzTeB/z8MnLi.0bvBjgINXnSK26W6ZEUAIa',1,1,0,NULL,'2026-08-31 16:39:57.049025','2026-08-26 17:22:37.707391','2026-08-31 16:39:57.049025'),('cf376f33-9755-42f2-8280-f50a077f248a',NULL,NULL,'saleh mohiuddin','salehmohiuddin0786@gmail.com',NULL,'$2a$10$YKic13gSL/5LDcXM75lsAug/F3Cil82MNkL4epZemYJlRxHcObCe2',1,0,0,NULL,'2026-08-31 17:10:18.092674','2026-08-26 17:22:06.830360','2026-08-31 17:10:18.092674');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping routines for database 'cooperative_society'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-09 11:50:58
