/**
 * Type definitions for the audit backend API
 */

// Lighthouse metric categories
export type MetricCategory = 'accessibility' | 'seo' | 'performance' | 'best-practices';

// Request payload for audit endpoints
export interface AuditRequest {
    url: string;
    metrics: MetricCategory[];
    'use-old-report'?: boolean; // If true, use cached report if available (default: false)
}

// Individual audit item from Lighthouse
export interface LighthouseAudit {
    id: string;
    title: string;
    description: string;
    score: number | null;
    scoreDisplayMode?: string;
    displayValue?: string;
    details?: any;
}

// Filtered audit result (only failing audits)
export interface FilteredAudit {
    id: string;
    title: string;
    description: string;
    score: number | null;
    category: MetricCategory;
    displayValue?: string;
}

// Filtered audit response
export interface FilteredAuditResult {
    url: string;
    timestamp: string;
    requestedMetrics: MetricCategory[];
    failingAudits: FilteredAudit[];
    summary: {
        totalFailing: number;
        byCategory: Record<MetricCategory, number>;
    };
}

// Dev report response
export interface DevReportResponse {
    filteredAudits: FilteredAuditResult;
    devReport: string;
}

// Client report response
export interface ClientReportResponse {
    filteredAudits: FilteredAuditResult;
    clientReport: string;
}

// Lighthouse result type (simplified)
export interface LighthouseResult {
    requestedUrl: string;
    finalUrl: string;
    fetchTime: string;
    categories: {
        accessibility?: { score: number | null; auditRefs: Array<{ id: string; weight: number }> };
        seo?: { score: number | null; auditRefs: Array<{ id: string; weight: number }> };
        performance?: { score: number | null; auditRefs: Array<{ id: string; weight: number }> };
        'best-practices'?: { score: number | null; auditRefs: Array<{ id: string; weight: number }> };
    };
    audits: Record<string, LighthouseAudit>;
}

// Storage metadata
export interface StoredAudit {
    filename: string;
    timestamp: Date;
    url: string;
}

// Cache database record
export interface CachedReport {
    url: string;
    metrics: MetricCategory[];
    metricsKey: string; // Sorted metrics joined as string for lookup
    lighthouseResult: LighthouseResult;
    filteredResult: FilteredAuditResult;
    createdAt: string; // ISO timestamp
    expiresAt: string; // ISO timestamp (createdAt + 1 week)
}
