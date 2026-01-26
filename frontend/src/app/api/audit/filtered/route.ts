import { NextRequest, NextResponse } from 'next/server';
import { runLighthouse } from '@/lib/lighthouse';
import { filterFailingAudits } from '@/lib/filter';
import { storeFilteredAudit } from '@/lib/storage';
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
 * 1. Runs Lighthouse once with all requested metrics
 * 2. Filters to only failing audits (score === 0 or null)
 * 3. Persists filtered results to /content/audits
 * 4. Returns filtered JSON (never raw Lighthouse data)
 * 
 * Request body:
 * {
 *   "url": "https://example.com",
 *   "metrics": ["accessibility", "seo", "performance", "best-practices"]
 * }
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

        // Validate URL format
        try {
            new URL(body.url);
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

        console.log(`Starting audit for ${body.url} with metrics: ${body.metrics.join(', ')}`);

        // Step 1: Run Lighthouse once (raw JSON is transient, in-memory only)
        const lighthouseResult = await runLighthouse(body.url, body.metrics as MetricCategory[]);

        // Step 2: Filter to only failing audits
        const filteredResult = filterFailingAudits(lighthouseResult, body.metrics as MetricCategory[]);

        // Step 3: Persist filtered results (raw JSON is discarded here)
        const filename = await storeFilteredAudit(filteredResult);

        console.log(`Audit complete. Stored as ${filename}. Found ${filteredResult.summary.totalFailing} failing audits.`);

        // Step 4: Return filtered results
        return NextResponse.json(filteredResult, { status: 200 });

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
