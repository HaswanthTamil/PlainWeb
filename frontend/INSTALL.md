# Installation Instructions

## Required Dependencies

Run this command to install the required package:

```bash
npm install lighthouse
```

**Note:** We only need the `lighthouse` package. The implementation uses Lighthouse CLI via child process to avoid webpack bundling issues with dynamic imports.

## What This Package Does

- **lighthouse** - Google's automated tool for auditing web pages (used via CLI)

## After Installation

1. Start the development server:
   ```bash
   npm run dev
   ```

2. Test the API endpoints (see endpoints documentation)

3. (Optional) Configure Gemini API:
   ```bash
   cp .env.example .env.local
   # Edit .env.local and add your GEMINI_API_KEY
   ```

## Verification

After installation, verify the setup:

```bash
# Check that Lighthouse is installed
npx lighthouse --version

# Start dev server
npm run dev

# In another terminal, test the API
curl -X POST http://localhost:3000/api/audit/filtered \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example.com", "metrics": ["accessibility"]}'
```

If successful, you should see a JSON response with filtered audit results.

## Technical Note

The implementation uses Lighthouse CLI via Node.js child process instead of importing the Lighthouse library directly. This approach:
- Avoids webpack bundling issues with Lighthouse's dynamic imports
- Works reliably in Next.js API routes
- Provides the same functionality with better compatibility
