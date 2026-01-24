## 1. Internal Lighthouse Runner (`src/lib/lighthouse.ts`)

*Note: This is a library function, not a public API endpoint.*

- **Purpose**: Executes a full Lighthouse audit (all categories) in a single run.
- **Output**: Returns the full raw Lighthouse JSON object.
- **Lifecycle**: Output is transient and treated as in-memory data; never persisted.

---

## 2. Filtered Audit Store (`/api/audit/filtered`)

### POST `/api/audit/filtered`
- **Purpose**: Orchestrates the Lighthouse run via `lib/lighthouse`, filters noise, and persists the result.
- **Responsibility**:
    1. Calls the internal Lighthouse runner for the specified URL.
    2. Filters the raw JSON to:
        - Include only requested metrics.
        - Retain only failing items (score === 0 or score === null).
    3. Combines results into a single report object.
    4. Stores the filtered report in the file system (expires in 30 days).

- **Request**:
    ```json
    {
      "url": "string",
      "metrics": ["accessibility", "seo", "performance", "best-practices"]
    }
    ```
- **Response**: Combined and filtered Lighthouse report JSON.

---

## 3. Developer-Focused AI Report (`/api/audit/dev-report`)

### POST `/api/audit/dev-report`
- **Purpose**: Generates technical, actionable feedback for developers using Gemini.
- **Responsibility**:
    1. Retrieves the filtered report.
    2. Prompts Gemini to explain issues in simple technical language.
    3. Provides fix steps and explains why it matters.
- **Request**:
    ```json
    {
      "url": "string",
      "metrics": ["accessibility", "seo", "performance", "best-practices"]
    }
    ```
- **Response**: AI-generated technical report (Markdown/JSON).

---

## 4. Client-Focused AI Report (`/api/audit/client-report`)

### POST `/api/audit/client-report`
- **Purpose**: Generates non-technical, business-centric feedback using Gemini.
- **Responsibility**:
    1. Retrieves the filtered report.
    2. Prompts Gemini to focus on business impact and user experience.
    3. Avoids technical jargon and implementation details.
- **Request**:
    ```json
    {
      "url": "string",
      "metrics": ["accessibility", "seo", "performance", "best-practices"]
    }
    ```
- **Response**: AI-generated client-friendly report (Markdown/JSON).

---

## General Rules
- **Authentication**: None (as per constraints).
- **Storage**: File-based JSON storage in `backend/content/audits/`.
- **Runtime**: Node.js only.
- **Frontend Interaction**: The frontend should only call `/filtered`, `/dev-report`, and `/client-report`.
