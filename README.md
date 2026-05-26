# Transaction Reconciliation Engine

A robust, production-grade REST API backend built with Node.js, Express, and MongoDB for reconciling cryptocurrency transactions between a User's internal system and Exchange reports.

## Prerequisites

- Node.js (v18 or higher recommended)
- MongoDB (running locally on port 27017 or a valid MongoDB URI)

## Setup & Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Environment Variables:**
   Ensure your `.env` file is present in the root directory. Example configuration:
   ```env
   PORT=3019
   MONGO_URI=mongodb://localhost:27017/reconciliation
   TIMESTAMP_TOLERANCE_SECONDS=300
   QUANTITY_TOLERANCE_PCT=0.01
   ```

3. **Start the Server:**
   ```bash
   npm run start
   # or for development mode:
   npm run dev
   ```

   The server will start on `http://localhost:3019`.

## API Endpoints

### 1. Health Check
- **GET `/check`**
- Returns a simple 200 OK to verify the server is running. Ensure there are no trailing newlines in your URL when using API clients (e.g., `http://localhost:3019/check`).

### 2. Trigger Reconciliation
- **POST `/reconcile`**
- **Content-Type:** `multipart/form-data`
- **Body:**
  - `userTransactions` (File, CSV)
  - `exchangeTransactions` (File, CSV)
  - `timestampToleranceSeconds` (Text, Optional) - Overrides `.env`
  - `quantityTolerancePct` (Text, Optional) - Overrides `.env`
- **Response:** `{ "runId": "uuid-here", "status": "completed" }`

### 3. Get Reconciliation Summary
- **GET `/report/:runId/summary`**
- Returns counts for Matched, Conflicting, Unmatched User, and Unmatched Exchange records.

### 4. Get Unmatched Records
- **GET `/report/:runId/unmatched`**
- Returns JSON array of all transactions that could not be matched or conflicted.

### 5. Download Full Report (CSV)
- **GET `/report/:runId`**
- Generates and downloads a complete `reconciliation_report_<runId>.csv` stream.

---

## Key Decisions & Assumptions

Several assumptions and architectural decisions were made to address unclear requirements and ensure production-readiness:

### 1. Handling Invalid or Malformed Data
Instead of failing an entire ingestion batch due to a few malformed CSV rows (e.g., missing timestamps or unparseable quantities), the system is designed to ingest everything. Validation uses `zod`. Rows that fail validation are marked with `isValid: false` and saved in the database with their `errorReason`. The matching engine then strictly operates only on `isValid: true` transactions.

### 2. Tolerance Configuration
The assignment mentioned "configurable" tolerances. This was implemented at two levels:
* **Global defaults** via environment variables (`TIMESTAMP_TOLERANCE_SECONDS` and `QUANTITY_TOLERANCE_PCT`).
* **Per-run overrides** by accepting these values as optional parameters in the `POST /reconcile` payload. This allows dynamic adjustments without restarting the server or modifying the code.

### 3. Intelligent Type Mapping for Transfers
A user withdrawing crypto (`TRANSFER_OUT`) from their internal wallet to an exchange will appear as a deposit (`TRANSFER_IN`) on the exchange side. The matching engine intelligently maps these opposing transfer types together rather than demanding an exact string match.

### 4. Conflict Resolution Strategy
The categorization logic is granular:
* **Matched:** Exact property match or properties fall within the defined time and quantity tolerances.
* **Conflicting:** Triggered if there is a perfect `transaction_id` match but differing properties. It also triggers if the Asset and Type match, and *either* the Timestamp *or* Quantity passes the tolerance check, but not both.
* **Unmatched:** No reasonable pairing could be established.

### 5. Database Choice (MongoDB)
MongoDB was chosen to persist the transactions and reports. This allows for scalable reporting endpoints (fetching summaries and streaming CSVs without keeping massive arrays in memory) and provides schema flexibility to accommodate unstructured `note` fields or varying column sets from different exchanges.

### 6. Robust File Cleanup
Uploaded CSV files are temporarily stored using `multer`. To prevent disk space leaks in the event of an unexpected crash or parsing error, the system wraps file deletions in a `finally` block within the ingestion controller, guaranteeing cleanup regardless of success or failure.

### 7. Project Structure
Based on earlier preferences, the standard `src/` folder abstraction was removed, flattening the architecture to have `controllers`, `services`, `routes`, and `models` at the project root for streamlined navigation and simplicity.
