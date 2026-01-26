import { exec } from 'child_process';
import { promisify } from 'util';
import { LighthouseResult, MetricCategory } from '../types';

const execAsync = promisify(exec);

/**
 * Internal Lighthouse runner
 * 
 * Responsibilities:
 * - Run Lighthouse exactly once per request
 * - Collect all requested categories in a single run
 * - Return raw Lighthouse JSON (transient, in-memory only)
 * 
 * Rules:
 * - This is an internal function, NOT an API route
 * - No filtering happens here
 * - No persistence happens here
 * - Raw JSON is never stored
 * 
 * Implementation:
 * - Uses Lighthouse CLI via child process to avoid webpack bundling issues
 * - Lighthouse's dynamic imports don't work with Next.js webpack
 */

export async function runLighthouse(
    url: string,
    metrics: MetricCategory[]
): Promise<LighthouseResult> {
    try {
        // Map our metric names to Lighthouse category names
        const categoryMap: Record<MetricCategory, string> = {
            'accessibility': 'accessibility',
            'seo': 'seo',
            'performance': 'performance',
            'best-practices': 'best-practices',
        };

        // Build the categories list for Lighthouse CLI
        const categories = metrics.map(m => categoryMap[m]);
        const categoriesFlag = categories.map(c => `--only-categories=${c}`).join(' ');

        // Build the Lighthouse CLI command
        // Output to stdout as JSON, run in headless Chrome
        const command = `npx lighthouse "${url}" \
            ${categoriesFlag} \
            --output=json \
            --output-path=stdout \
            --chrome-flags="--headless --disable-gpu --no-sandbox" \
            --quiet`;

        console.log('Running Lighthouse audit...');

        // Execute Lighthouse CLI
        const { stdout, stderr } = await execAsync(command, {
            maxBuffer: 10 * 1024 * 1024, // 10MB buffer for large JSON output
            timeout: 120000, // 2 minute timeout
        });

        if (stderr && !stderr.includes('Chrome')) {
            // Some stderr output is normal (Chrome warnings), only log unexpected errors
            console.warn('Lighthouse stderr:', stderr);
        }

        // Parse the JSON output
        const lighthouseResult = JSON.parse(stdout) as LighthouseResult;

        if (!lighthouseResult || !lighthouseResult.categories) {
            throw new Error('Lighthouse failed to return valid results');
        }

        console.log('Lighthouse audit completed successfully');

        // Return the Lighthouse Result (LHR) - this is transient
        // It will be filtered immediately and the raw data discarded
        return lighthouseResult;

    } catch (error) {
        console.error('Lighthouse execution failed:', error);

        if (error instanceof Error) {
            // Provide more helpful error messages
            if (error.message.includes('ENOENT')) {
                throw new Error('Lighthouse CLI not found. Run: npm install lighthouse');
            }
            if (error.message.includes('timeout')) {
                throw new Error('Lighthouse audit timed out. The target URL may be too slow.');
            }
            throw new Error(`Failed to run Lighthouse audit: ${error.message}`);
        }

        throw new Error('Failed to run Lighthouse audit: Unknown error');
    }
}
