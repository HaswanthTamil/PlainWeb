import fs from 'fs/promises';
import path from 'path';
import { FilteredAuditResult, StoredAudit } from '../types';

/**
 * File-based storage layer
 * 
 * Responsibilities:
 * - Store filtered reports under /content/audits
 * - Retain reports for 30 days
 * - Remove expired reports when new writes occur
 * 
 * Rules:
 * - No concurrency guarantees needed (single-user, low write frequency)
 * - Simple file-based persistence
 * - Only filtered audits are stored (never raw Lighthouse JSON)
 */

const AUDITS_DIR = path.join(process.cwd(), 'content', 'audits');
const RETENTION_DAYS = 30;

/**
 * Ensure the audits directory exists
 */
async function ensureAuditsDirectory(): Promise<void> {
    try {
        await fs.access(AUDITS_DIR);
    } catch {
        // Directory doesn't exist, create it
        await fs.mkdir(AUDITS_DIR, { recursive: true });
    }
}

/**
 * Generate a filename for the audit report
 * Format: YYYY-MM-DD_HH-MM-SS_domain.json
 */
function generateFilename(url: string): string {
    const now = new Date();
    const timestamp = now.toISOString()
        .replace(/T/, '_')
        .replace(/:/g, '-')
        .split('.')[0]; // Remove milliseconds

    // Extract domain from URL for readability
    let domain = 'unknown';
    try {
        const urlObj = new URL(url);
        domain = urlObj.hostname.replace(/\./g, '-');
    } catch {
        domain = url.replace(/[^a-zA-Z0-9]/g, '-').substring(0, 50);
    }

    return `${timestamp}_${domain}.json`;
}

/**
 * Get all stored audit files with metadata
 */
async function getStoredAudits(): Promise<StoredAudit[]> {
    await ensureAuditsDirectory();

    try {
        const files = await fs.readdir(AUDITS_DIR);
        const auditFiles: StoredAudit[] = [];

        for (const file of files) {
            if (!file.endsWith('.json')) {
                continue;
            }

            const filePath = path.join(AUDITS_DIR, file);
            const stats = await fs.stat(filePath);

            // Try to extract URL from filename
            const parts = file.split('_');
            const domain = parts.slice(2).join('_').replace('.json', '').replace(/-/g, '.');

            auditFiles.push({
                filename: file,
                timestamp: stats.mtime,
                url: domain,
            });
        }

        return auditFiles;
    } catch (error) {
        console.error('Error reading audit files:', error);
        return [];
    }
}

/**
 * Remove audit files older than RETENTION_DAYS
 */
async function cleanupExpiredAudits(): Promise<void> {
    const storedAudits = await getStoredAudits();
    const now = new Date();
    const retentionMs = RETENTION_DAYS * 24 * 60 * 60 * 1000;

    for (const audit of storedAudits) {
        const age = now.getTime() - audit.timestamp.getTime();

        if (age > retentionMs) {
            const filePath = path.join(AUDITS_DIR, audit.filename);
            try {
                await fs.unlink(filePath);
                console.log(`Removed expired audit: ${audit.filename}`);
            } catch (error) {
                console.error(`Failed to remove expired audit ${audit.filename}:`, error);
            }
        }
    }
}

/**
 * Store a filtered audit report
 * This is the ONLY function that writes audit data to disk
 * Raw Lighthouse JSON is NEVER passed to this function
 */
export async function storeFilteredAudit(filteredResult: FilteredAuditResult): Promise<string> {
    await ensureAuditsDirectory();

    // Clean up expired audits before storing new one
    await cleanupExpiredAudits();

    const filename = generateFilename(filteredResult.url);
    const filePath = path.join(AUDITS_DIR, filename);

    try {
        // Write the filtered audit result to disk
        await fs.writeFile(
            filePath,
            JSON.stringify(filteredResult, null, 2),
            'utf-8'
        );

        console.log(`Stored filtered audit: ${filename}`);
        return filename;
    } catch (error) {
        console.error('Failed to store audit:', error);
        throw new Error(`Failed to store audit: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Retrieve a stored audit by filename
 */
export async function getStoredAudit(filename: string): Promise<FilteredAuditResult | null> {
    const filePath = path.join(AUDITS_DIR, filename);

    try {
        const content = await fs.readFile(filePath, 'utf-8');
        return JSON.parse(content) as FilteredAuditResult;
    } catch (error) {
        console.error(`Failed to read audit ${filename}:`, error);
        return null;
    }
}

/**
 * List all stored audits
 */
export async function listStoredAudits(): Promise<StoredAudit[]> {
    return getStoredAudits();
}
