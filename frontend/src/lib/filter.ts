import { LighthouseResult, FilteredAudit, FilteredAuditResult, MetricCategory } from '../types';

/**
 * Filter logic for Lighthouse results
 * 
 * Responsibilities:
 * - Accept raw Lighthouse JSON and requested metrics
 * - Extract only audits where score === 0 OR score === null
 * - Return a minimal filtered JSON object
 * 
 * Rules:
 * - Only failing audits are included
 * - Passing audits (score > 0) are discarded
 * - Reduces payload size significantly
 */

export function filterFailingAudits(
    lighthouseResult: LighthouseResult,
    requestedMetrics: MetricCategory[]
): FilteredAuditResult {
    const failingAudits: FilteredAudit[] = [];
    const categoryCounts: Record<MetricCategory, number> = {
        'accessibility': 0,
        'seo': 0,
        'performance': 0,
        'best-practices': 0,
    };

    // Map category names to match Lighthouse format
    const categoryMap: Record<MetricCategory, string> = {
        'accessibility': 'accessibility',
        'seo': 'seo',
        'performance': 'performance',
        'best-practices': 'best-practices',
    };

    // Iterate through requested metrics
    for (const metric of requestedMetrics) {
        const categoryKey = categoryMap[metric];
        const category = lighthouseResult.categories[categoryKey as keyof typeof lighthouseResult.categories];

        if (!category) {
            continue; // Skip if category not found
        }

        // Get all audit references for this category
        const auditRefs = category.auditRefs || [];

        for (const auditRef of auditRefs) {
            const audit = lighthouseResult.audits[auditRef.id];

            if (!audit) {
                continue; // Skip if audit not found
            }

            // Filter: only include audits with score === 0 or score === null
            if (audit.score === 0 || audit.score === null) {
                failingAudits.push({
                    id: audit.id,
                    title: audit.title,
                    description: audit.description,
                    score: audit.score,
                    category: metric,
                    displayValue: audit.displayValue,
                });

                categoryCounts[metric]++;
            }
        }
    }

    // Build the filtered result
    return {
        url: lighthouseResult.finalUrl || lighthouseResult.requestedUrl,
        timestamp: new Date().toISOString(),
        requestedMetrics,
        failingAudits,
        summary: {
            totalFailing: failingAudits.length,
            byCategory: categoryCounts,
        },
    };
}
