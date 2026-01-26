import { NextRequest, NextResponse } from 'next/server';
import { FilteredAuditResult, DevReportResponse } from '@/types';

// Force Node.js runtime (required constraint)
export const runtime = 'nodejs';

export async function GET() {
    return NextResponse.json({
        "status": "live",
        "endpoint": "/api/audit/dev-report"
    })
}

/**
 * POST /api/audit/dev-report
 * 
 * Developer-friendly audit report that:
 * 1. Calls /api/audit/filtered internally to get filtered audits
 * 2. Sends filtered JSON to Gemini API
 * 3. Generates technical explanation focused on:
 *    - What is wrong (technical details)
 *    - Why it matters (impact on users/SEO)
 *    - How to fix it (code examples, best practices)
 * 
 * Request body: Same as /api/audit/filtered
 * {
 *   "url": "https://example.com",
 *   "metrics": ["accessibility", "seo", "performance", "best-practices"]
 * }
 */
export async function POST(request: NextRequest) {
    try {
        // Parse request body
        const body = await request.json();

        // Step 1: Call /api/audit/filtered internally
        const baseUrl = request.nextUrl.origin;
        const filteredResponse = await fetch(`${baseUrl}/api/audit/filtered`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
        });

        if (!filteredResponse.ok) {
            const error = await filteredResponse.json();
            return NextResponse.json(error, { status: filteredResponse.status });
        }

        const filteredAudits: FilteredAuditResult = await filteredResponse.json();

        // Step 2: Generate developer-friendly report using Gemini
        const devReport = await generateDevReport(filteredAudits);

        // Step 3: Return combined response
        const response: DevReportResponse = {
            filteredAudits,
            devReport,
        };

        return NextResponse.json(response, { status: 200 });

    } catch (error) {
        console.error('Dev report generation failed:', error);

        return NextResponse.json(
            {
                error: 'Dev report generation failed',
                message: error instanceof Error ? error.message : 'Unknown error'
            },
            { status: 500 }
        );
    }
}

/**
 * Generate developer-friendly report using Gemini API
 */
async function generateDevReport(filteredAudits: FilteredAuditResult): Promise<string> {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        console.warn('GEMINI_API_KEY not configured, returning structured summary instead');
        return generateFallbackDevReport(filteredAudits);
    }

    try {
        // Prepare the prompt for Gemini
        const prompt = `You are a senior web developer reviewing accessibility and performance audit results.

Audit URL: ${filteredAudits.url}
Total Failing Audits: ${filteredAudits.summary.totalFailing}

Failing Audits by Category:
${Object.entries(filteredAudits.summary.byCategory)
                .filter(([_, count]) => count > 0)
                .map(([category, count]) => `- ${category}: ${count} issues`)
                .join('\n')}

Detailed Failing Audits:
${filteredAudits.failingAudits.map((audit, idx) => `
${idx + 1}. [${audit.category.toUpperCase()}] ${audit.title}
   ID: ${audit.id}
   Score: ${audit.score === null ? 'N/A' : audit.score}
   Description: ${audit.description}
   ${audit.displayValue ? `Value: ${audit.displayValue}` : ''}
`).join('\n')}

Please provide a developer-friendly report that explains:
1. **What is wrong**: Technical details of each failing audit
2. **Why it matters**: Impact on users, SEO, and web standards
3. **How to fix it**: Specific code examples and best practices

Format the response in clear markdown with code examples where applicable.`;

        // Call Gemini API
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    contents: [{
                        parts: [{
                            text: prompt
                        }]
                    }],
                    generationConfig: {
                        temperature: 0.7,
                        maxOutputTokens: 2048,
                    }
                }),
            }
        );

        if (!response.ok) {
            throw new Error(`Gemini API error: ${response.statusText}`);
        }

        const data = await response.json();
        const generatedText = data.candidates?.[0]?.content?.parts?.[0]?.text;

        if (!generatedText) {
            throw new Error('No text generated from Gemini API');
        }

        return generatedText;

    } catch (error) {
        console.error('Gemini API call failed:', error);
        return generateFallbackDevReport(filteredAudits);
    }
}

/**
 * Fallback report generator when Gemini API is unavailable
 */
function generateFallbackDevReport(filteredAudits: FilteredAuditResult): string {
    return `# Developer Audit Report

**URL:** ${filteredAudits.url}  
**Audit Date:** ${new Date(filteredAudits.timestamp).toLocaleString()}  
**Total Failing Audits:** ${filteredAudits.summary.totalFailing}

## Summary by Category

${Object.entries(filteredAudits.summary.byCategory)
            .filter(([_, count]) => count > 0)
            .map(([category, count]) => `- **${category}**: ${count} failing audit(s)`)
            .join('\n')}

## Failing Audits

${filteredAudits.failingAudits.map((audit, idx) => `
### ${idx + 1}. ${audit.title}

**Category:** ${audit.category}  
**Audit ID:** \`${audit.id}\`  
**Score:** ${audit.score === null ? 'Not Applicable' : audit.score}

**Description:** ${audit.description}

${audit.displayValue ? `**Value:** ${audit.displayValue}\n` : ''}
**What to do:** Review the Lighthouse documentation for \`${audit.id}\` to understand the specific requirements and implementation steps.

---
`).join('\n')}

## Next Steps

1. Review each failing audit above
2. Consult the official Lighthouse documentation for detailed guidance
3. Implement fixes incrementally and re-test
4. Consider using automated accessibility testing tools in your CI/CD pipeline

**Note:** Configure GEMINI_API_KEY environment variable to get AI-powered fix recommendations.
`;
}
