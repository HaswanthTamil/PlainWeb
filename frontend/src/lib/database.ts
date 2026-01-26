import fs from 'fs/promises';
import path from 'path';
import { CachedReport, LighthouseResult, FilteredAuditResult, MetricCategory } from '../types';

/**
 * JSON Database for caching Lighthouse reports
 * 
 * IMPORTANT: Cache ALWAYS stores ALL metrics (accessibility, seo, performance, best-practices)
 * regardless of what metrics were requested. This allows any subset of metrics to use cached data.
 * 
 * Responsibilities:
 * - Store Lighthouse reports with ALL metrics and 1-week retention
 * - Lookup cached reports by URL only (metrics are ignored)
 * - Auto-cleanup expired records on read/write
 * - Filter cached results for requested metrics on retrieval
 * 
 * Storage:
 * - Single JSON file: /content/cache/reports-cache.json
 * - Records expire after 1 week (7 days)
 */

const CACHE_DIR = path.join(process.cwd(), 'content', 'cache');
const CACHE_FILE = path.join(CACHE_DIR, 'reports-cache.json');
const CACHE_RETENTION_DAYS = 7;

/**
 * Ensure the cache directory and file exist
 */
async function ensureCacheFile(): Promise<void> {
    try {
        await fs.access(CACHE_DIR);
    } catch {
        await fs.mkdir(CACHE_DIR, { recursive: true });
    }

    try {
        await fs.access(CACHE_FILE);
    } catch {
        // Create empty cache file
        await fs.writeFile(CACHE_FILE, JSON.stringify({ records: [] }, null, 2), 'utf-8');
    }
}

/**
 * Read all cached reports from database
 */
async function readCache(): Promise<CachedReport[]> {
    await ensureCacheFile();

    try {
        const content = await fs.readFile(CACHE_FILE, 'utf-8');
        const data = JSON.parse(content);
        return data.records || [];
    } catch (error) {
        console.error('Failed to read cache:', error);
        return [];
    }
}

/**
 * Write cached reports to database
 */
async function writeCache(records: CachedReport[]): Promise<void> {
    await ensureCacheFile();

    try {
        await fs.writeFile(
            CACHE_FILE,
            JSON.stringify({ records }, null, 2),
            'utf-8'
        );
    } catch (error) {
        console.error('Failed to write cache:', error);
        throw error;
    }
}

/**
 * Remove expired records from cache
 */
function cleanupExpiredRecords(records: CachedReport[]): CachedReport[] {
    const now = new Date();
    return records.filter(record => {
        const expiresAt = new Date(record.expiresAt);
        return expiresAt > now;
    });
}

/**
 * Generate a cache key from URL only (metrics are ignored since we always cache all metrics)
 */
function generateCacheKey(url: string): string {
    // Normalize URL (remove trailing slash, convert to lowercase)
    const normalizedUrl = url.toLowerCase().replace(/\/$/, '');
    return normalizedUrl;
}

/**
 * Filter cached Lighthouse results for specific metrics
 * Only includes audits with score === 0, null, or undefined
 */
function filterFailingAuditsFromCache(
    lighthouseResult: LighthouseResult,
    requestedMetrics: MetricCategory[]
): FilteredAuditResult {
    const failingAudits: any[] = [];
    const categoryCounts: Record<MetricCategory, number> = {
        'accessibility': 0,
        'seo': 0,
        'performance': 0,
        'best-practices': 0,
    };

    const categoryMap: Record<MetricCategory, string> = {
        'accessibility': 'accessibility',
        'seo': 'seo',
        'performance': 'performance',
        'best-practices': 'best-practices',
    };

    for (const metric of requestedMetrics) {
        const categoryKey = categoryMap[metric];
        const category = lighthouseResult.categories[categoryKey as keyof typeof lighthouseResult.categories];

        if (!category) continue;

        const auditRefs = category.auditRefs || [];

        for (const auditRef of auditRefs) {
            const audit = lighthouseResult.audits[auditRef.id];
            if (!audit) continue;

            // Filter: only include audits with score === 0, null, or undefined
            if (audit.score === 0 || audit.score === null || audit.score === undefined) {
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

/**
 * Lookup a cached report by URL
 * Returns the full cached Lighthouse result, filtered for requested metrics
 */
export async function getCachedReport(
    url: string,
    requestedMetrics: MetricCategory[]
): Promise<{ lighthouseResult: LighthouseResult; filteredResult: FilteredAuditResult } | null> {
    const records = await readCache();
    const cleanRecords = cleanupExpiredRecords(records);

    // Save cleaned records if any were removed
    if (cleanRecords.length !== records.length) {
        await writeCache(cleanRecords);
        console.log(`Cleaned up ${records.length - cleanRecords.length} expired cache records`);
    }

    const cacheKey = generateCacheKey(url);

    const cached = cleanRecords.find(record => record.metricsKey === cacheKey);

    if (cached) {
        console.log(`Cache HIT for ${url} (cached with all metrics, filtering for: ${requestedMetrics.join(', ')})`);

        // Re-filter the cached Lighthouse result for the requested metrics only
        const filteredResult = filterFailingAuditsFromCache(
            cached.lighthouseResult,
            requestedMetrics
        );

        return {
            lighthouseResult: cached.lighthouseResult,
            filteredResult,
        };
    }

    console.log(`Cache MISS for ${url}`);
    return null;
}

/**
 * Store a Lighthouse report in the cache
 * ALWAYS stores with ALL metrics, regardless of what was requested
 */
export async function cacheReport(
    url: string,
    lighthouseResult: LighthouseResult,
    filteredResult: FilteredAuditResult
): Promise<void> {
    const records = await readCache();
    const cleanRecords = cleanupExpiredRecords(records);

    const cacheKey = generateCacheKey(url);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + CACHE_RETENTION_DAYS * 24 * 60 * 60 * 1000);

    // Remove existing record for this URL if present
    const filteredRecords = cleanRecords.filter(record => record.metricsKey !== cacheKey);

    // Store ALL metrics (not just requested ones)
    const allMetrics: MetricCategory[] = ['accessibility', 'seo', 'performance', 'best-practices'];

    // Add new record with ALL metrics
    const newRecord: CachedReport = {
        url,
        metrics: allMetrics, // Always store all metrics
        metricsKey: cacheKey,
        lighthouseResult,
        filteredResult, // This is the filtered result for the originally requested metrics
        createdAt: now.toISOString(),
        expiresAt: expiresAt.toISOString(),
    };

    filteredRecords.push(newRecord);

    await writeCache(filteredRecords);
    console.log(`Cached report for ${url} with ALL metrics (expires: ${expiresAt.toISOString()})`);
}

/**
 * Get cache statistics
 */
export async function getCacheStats(): Promise<{
    totalRecords: number;
    expiredRecords: number;
    activeRecords: number;
}> {
    const records = await readCache();
    const cleanRecords = cleanupExpiredRecords(records);

    return {
        totalRecords: records.length,
        expiredRecords: records.length - cleanRecords.length,
        activeRecords: cleanRecords.length,
    };
}
