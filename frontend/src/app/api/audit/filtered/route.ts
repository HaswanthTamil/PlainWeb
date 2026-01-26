import { NextRequest, NextResponse } from 'next/server';
import { runLighthouse } from '@/lib/lighthouse';
import { filterFailingAudits } from '@/lib/filter';
import { storeFilteredAudit } from '@/lib/storage';
import { getCachedReport, cacheReport } from '@/lib/database';
import { normalizeUrlForLighthouse } from '@/lib/url-utils';
import { AuditRequest, MetricCategory } from '@/types';

// Force Node.js runtime (required constraint)
export const runtime = 'nodejs';

export async function GET() {
    return NextResponse.json({
        "status": "live",
        "endpoint": "/api/audit/filtered"
    })
}

/**
 * POST /api/audit/filtered
 * 
 * Main audit endpoint that:
 * 0. Normalizes the URL for consistent processing
 * 1. Checks cache if use-old-report is true (cache lookup by URL only)
 * 2. Runs Lighthouse with ALL metrics (if not cached)
 * 3. Filters to only failing audits (score === 0, null, or undefined)
 * 4. Caches the Lighthouse result with ALL metrics for 1 week
 * 5. Persists filtered results to /content/audits
 * 6. Returns filtered JSON for requested metrics only
 * 
 * Request body:
 * {
 *   "url": "https://example.com",
 *   "metrics": ["accessibility", "seo"],  // Can request subset
 *   "use-old-report": false  // Optional: use cached report if available
 * }
 * 
 * NOTE: Cache always stores ALL metrics, so any metric combination can use cached data
 */
export async function POST(request: NextRequest) {
    try {
        // Parse and validate request body
        const body: AuditRequest = await request.json();

        if (!body.url || typeof body.url !== 'string') {
            return NextResponse.json(
                { error: 'Invalid or missing URL' },
                { status: 400 }
            );
        }

        if (!body.metrics || !Array.isArray(body.metrics) || body.metrics.length === 0) {
            return NextResponse.json(
                { error: 'Invalid or missing metrics array' },
                { status: 400 }
            );
        }

        // Normalize the URL before any processing
        const normalizedUrl = normalizeUrlForLighthouse(body.url);
        console.log(`Original URL: ${body.url}, Normalized: ${normalizedUrl}`);

        // Validate URL format
        try {
            new URL(normalizedUrl);
        } catch {
            return NextResponse.json(
                { error: 'Invalid URL format' },
                { status: 400 }
            );
        }

        // Validate metrics
        const validMetrics: MetricCategory[] = ['accessibility', 'seo', 'performance', 'best-practices'];
        const invalidMetrics = body.metrics.filter(m => !validMetrics.includes(m as MetricCategory));

        if (invalidMetrics.length > 0) {
            return NextResponse.json(
                { error: `Invalid metrics: ${invalidMetrics.join(', ')}` },
                { status: 400 }
            );
        }

        const useOldReport = body['use-old-report'] === true;

        // Step 1: Check cache if use-old-report is true
        // Cache lookup is by URL only, then filtered for requested metrics
        if (useOldReport) {
            const cached = await getCachedReport(normalizedUrl, body.metrics as MetricCategory[]);
            if (cached) {
                console.log(`Using cached report for ${normalizedUrl}`);

                // Still persist to /content/audits for consistency
                await storeFilteredAudit(cached.filteredResult);

                return NextResponse.json(cached.filteredResult, {
                    status: 200,
                    headers: { 'X-Cache-Status': 'HIT' }
                });
            }
            console.log(`No cached report found for ${normalizedUrl}, running new audit`);
        }

        // Step 2: Run Lighthouse with ALL metrics (not just requested ones)
        // This ensures we can cache and reuse for any metric combination
        const allMetrics: MetricCategory[] = ['accessibility', 'seo', 'performance', 'best-practices'];
        console.log(`Starting audit for ${normalizedUrl} with ALL metrics (will filter for: ${body.metrics.join(', ')})`);

        const lighthouseResult = await runLighthouse(normalizedUrl, allMetrics);

        // Step 3: Filter to only failing audits for the REQUESTED metrics
        const filteredResult = filterFailingAudits(lighthouseResult, body.metrics as MetricCategory[]);

        // Step 4: Cache the FULL report with ALL metrics for 1 week
        await cacheReport(normalizedUrl, lighthouseResult, filteredResult);

        // Step 5: Persist filtered results (for requested metrics only)
        const filename = await storeFilteredAudit(filteredResult);

        console.log(`Audit complete. Stored as ${filename}. Found ${filteredResult.summary.totalFailing} failing audits.`);

        // Step 6: Return filtered results for requested metrics
        return NextResponse.json(filteredResult, {
            status: 200,
            headers: { 'X-Cache-Status': 'MISS' }
        });

    } catch (error) {
        console.error('Audit failed:', error);

        return NextResponse.json(
            {
                error: 'Audit failed',
                message: error instanceof Error ? error.message : 'Unknown error'
            },
            { status: 500 }
        );
    }
}
