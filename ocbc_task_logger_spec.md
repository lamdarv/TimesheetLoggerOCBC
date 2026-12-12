# Project Specification: OCBC Task Logger & Timesheet Exporter

## 1. Project Overview
A web-based internal tool to log daily tasks, working hours, and generate a daily/monthly timesheet in Excel format based on a specific template. The app will persist data using a PostgreSQL database.

## 2. Tech Stack Requirements
*   **Frontend & Backend:** Next.js (Fullstack App) OR React.js (Frontend) + Express/Node.js (Backend). *AI, please choose the stack that allows for the fastest full-stack development in this environment.*
*   **Database:** PostgreSQL (using NeonDB).
*   **ORM/Query Builder:** Prisma or Drizzle ORM (for easy database management).
*   **Excel Library:** `exceljs` (Node.js) is STRICTLY REQUIRED because it can load existing `.xlsx` templates, modify specific cells, insert images, and preserve existing formulas without breaking them.

## 3. Database Schema
*   **Table `tasks`:** 
    *   `id` (PK, UUID)
    *   `date` (Date)
    *   `start_time` (Time)
    *   `end_time` (Time)
    *   `total_hours` (Numeric)
    *   `remarks` (Text - Deskripsi task di OCBC)
    *   `attendance_status` (Enum/String: Kerja / Sakit / Cuti / Alfa)
*   **Table `settings` (or Config file):** 
    *   `consultant_name` (Default: Lamda Richo Vanjaya Sumaryadi)
    *   `position` (Default: IT System Analyst - OCBC)
    *   `signature_image_path` (Path/URL to the uploaded signature image)

## 4. Key Features & Business Logic

### A. Environment & Security
*   **CRITICAL:** NEVER ask for or hardcode the real database credentials. Always use `process.env.DATABASE_URL`. Create a `.env.example` file for the user.

### B. Core Features
*   **Dashboard/Form:** A clean UI (using Tailwind CSS) to input daily tasks and upload a transparent `.png` signature.
*   **Data Table:** View, edit, and delete logged tasks fetched from NeonDB.

### C. Excel Integration Rule (The Template Logic)
*   The system MUST load an existing local template file named exactly `Format Timesheet 79.xlsx`.
*   **Header Injection:** Write Consultant Name to Cell `B1`, Position to `B2`, and Period to `B3`.
*   **Data Loop:** Loop through the `tasks` data and insert them starting from Row 8 (up to Row 38). Map the columns as follows:
    *   Column A: Date
    *   Column B: Start Hour
    *   Column C: "-" (Leave as is or fill with a dash)
    *   Column D: End Hour
    *   Column E: Total Hour (Calculate the duration in hours)
    *   Column F: Remarks / Attendance Status
*   **WARNING - FORMULA PROTECTION:** You are STRICTLY FORBIDDEN from overwriting, deleting, or recalculating rows 41-47. These rows contain existing formulas (e.g., `=COUNTIF(...)`, attendance calculations, percentages). Just insert data into rows 8-38 and let Excel handle the formulas when the user opens the file.
*   **SIGNATURE INJECTION:** Use `exceljs` image insertion to place the uploaded Employee Signature `.png` over the "Tanda Tangan Pegawai" area (around Cell `C49`).
*   Leave the "Disetujui Oleh" (Manager Signature) area (Cell `F49`) completely blank.

## 5. AI Instruction to Begin
Please bootstrap this full-stack application. Start by setting up the database connection and the schema, then build the UI for logging tasks. Finally, implement the `exceljs` export logic exactly as described, paying special attention to formula preservation and image injection.