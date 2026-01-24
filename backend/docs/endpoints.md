# API Service Contract - aud-auto Backend

This document defines the API endpoints for the `aud-auto` backend. All endpoints are hosted within the Next.js App Router under `/api/`.

## 1. Internal Lighthouse Runner (`/audit/raw/*`)

These endpoints are internal-only and used to fetch raw Lighthouse data for specific categories. They are not intended for direct frontend consumption.

### POST `/api/audit/raw/accessibility`
- **Purpose**: Executes a Lighthouse audit for the Accessibility category.
- **Payload**: `{ "url": "string" }`
- **Response**: Raw Lighthouse JSON for Accessibility.

### POST `/api/audit/raw/seo`
- **Purpose**: Executes a Lighthouse audit for the SEO category.
- **Payload**: `{ "url": "string" }`
- **Response**: Raw Lighthouse JSON for SEO.

### POST `/api/audit/raw/performance`
- **Purpose**: Executes a Lighthouse audit for the Performance category.
- **Payload**: `{ "url": "string" }`
- **Response**: Raw Lighthouse JSON for Performance.

### POST `/api/audit/raw/best-practices`
- **Purpose**: Executes a Lighthouse audit for the Best Practices category.
- **Payload**: `{ "url": "string" }`
- **Response**: Raw Lighthouse JSON for Best Practices.

---

## 2. Filtered Audit Store (`/api/audit/filtered`)

### POST `/api/audit/filtered`
- **Purpose**: Orchestrates raw audits, filters noise, and persists results.
- **Responsibility**:
    1. Calls `/audit/raw/*` endpoints for requested metrics.
    2. Filters results to retain only failing items (score === 0 or score === null).
    3. Combines results into a single report object.
    4. Stores the report in the file system (expires in 30 days).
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
