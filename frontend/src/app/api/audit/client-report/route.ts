import { NextRequest, NextResponse } from 'next/server';
import { FilteredAuditResult, ClientReportResponse } from '@/types';

// Force Node.js runtime (required constraint)
export const runtime = 'nodejs';

export async function GET() {
    return NextResponse.json({
        "status": "live",
        "endpoint": "/api/audit/client-report"
    })
}

/**
 * POST /api/audit/client-report
 * 
 * Client-friendly audit report that:
 * 1. Calls /api/audit/filtered internally to get filtered audits
 * 2. Sends filtered JSON to Gemini API
 * 3. Generates non-technical explanation focused on:
 *    - Business impact
 *    - User experience implications
 *    - Avoids technical jargon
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

        // Step 2: Generate client-friendly report using Gemini
        const clientReport = await generateClientReport(filteredAudits);

        // Step 3: Return combined response
        const response: ClientReportResponse = {
            filteredAudits,
            clientReport,
        };

        return NextResponse.json(response, { status: 200 });

    } catch (error) {
        console.error('Client report generation failed:', error);

        return NextResponse.json(
            {
                error: 'Client report generation failed',
                message: error instanceof Error ? error.message : 'Unknown error'
            },
            { status: 500 }
        );
    }
}

/**
 * Generate client-friendly report using Gemini API
 */
async function generateClientReport(filteredAudits: FilteredAuditResult): Promise<string> {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        console.warn('GEMINI_API_KEY not configured, returning structured summary instead');
        return generateFallbackClientReport(filteredAudits);
    }

    try {
        // Prepare the prompt for Gemini
        const prompt = `You are a business consultant explaining website audit results to a non-technical client.

Website: ${filteredAudits.url}
Total Issues Found: ${filteredAudits.summary.totalFailing}

Issues by Category:
${Object.entries(filteredAudits.summary.byCategory)
                .filter(([_, count]) => count > 0)
                .map(([category, count]) => `- ${category}: ${count} issues`)
                .join('\n')}

Specific Issues:
${filteredAudits.failingAudits.map((audit, idx) => `
${idx + 1}. ${audit.title}
   Category: ${audit.category}
   Description: ${audit.description}
`).join('\n')}

Please provide a client-friendly report that explains:
1. **Business Impact**: How these issues affect the business (conversions, revenue, brand reputation)
2. **User Experience**: How these issues affect visitors and customers
3. **Recommendations**: What should be prioritized and why (in simple terms)

IMPORTANT:
- Use simple, non-technical language
- Avoid jargon like "DOM", "HTML", "CSS", "JavaScript"
- Focus on business outcomes and user experience
- Use analogies when helpful
- Keep it concise and actionable

Format the response in clear, easy-to-read sections.`;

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
                        temperature: 0.8,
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
        return generateFallbackClientReport(filteredAudits);
    }
}

/**
 * Fallback report generator when Gemini API is unavailable
 */
function generateFallbackClientReport(filteredAudits: FilteredAuditResult): string {
    const categoryDescriptions: Record<string, string> = {
        'accessibility': 'how easy your website is to use for people with disabilities',
        'seo': 'how well search engines like Google can find and rank your website',
        'performance': 'how fast your website loads and responds',
        'best-practices': 'modern web standards and security practices',
    };

    return `# Website Audit Report

**Website:** ${filteredAudits.url}  
**Report Date:** ${new Date(filteredAudits.timestamp).toLocaleString()}

## Executive Summary

We found **${filteredAudits.summary.totalFailing} areas for improvement** on your website. These issues may be affecting your business by limiting your reach, slowing down user experience, or reducing search engine visibility.

## Issues by Category

${Object.entries(filteredAudits.summary.byCategory)
            .filter(([_, count]) => count > 0)
            .map(([category, count]) => {
                const description = categoryDescriptions[category] || category;
                return `### ${category.charAt(0).toUpperCase() + category.slice(1)}
**${count} issue(s) found** - This affects ${description}.`;
            })
            .join('\n\n')}

## What This Means for Your Business

### User Experience Impact
When visitors encounter these issues, they may:
- Have difficulty navigating or using your website
- Experience slow loading times
- Leave your site before completing desired actions
- Be unable to access certain features

### Business Impact
These issues can affect:
- **Search Rankings**: Lower visibility in Google and other search engines
- **Conversion Rates**: Fewer visitors completing purchases or sign-ups
- **Brand Reputation**: Negative perception of your business
- **Legal Compliance**: Potential accessibility compliance issues

## Recommendations

1. **Prioritize Accessibility**: Ensuring your website works for everyone expands your potential customer base and demonstrates social responsibility.

2. **Improve Performance**: Faster websites lead to better user satisfaction and higher conversion rates.

3. **Optimize for Search Engines**: Better SEO means more organic traffic and reduced marketing costs.

4. **Follow Best Practices**: Modern standards improve security, reliability, and user trust.

## Next Steps

We recommend working with your development team to address these issues systematically. Start with the highest-impact items that affect the most users.

**Note:** For detailed technical recommendations, request a developer report or configure GEMINI_API_KEY for AI-powered insights.
`;
}
