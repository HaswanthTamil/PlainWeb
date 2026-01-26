/**
 * URL normalization utilities
 * 
 * Ensures consistent URL formatting for:
 * - Lighthouse audits
 * - Cache lookups
 * - Storage filenames
 */

/**
 * Normalize a URL for consistent processing
 * 
 * Rules:
 * - Ensures protocol (defaults to https://)
 * - Converts to lowercase
 * - Removes trailing slashes
 * - Removes www. prefix (optional, configurable)
 * - Removes fragment identifiers (#)
 * - Preserves query parameters
 * 
 * @param url - The URL to normalize
 * @param options - Normalization options
 * @returns Normalized URL string
 */
export function normalizeUrl(
    url: string,
    options: {
        removeWww?: boolean;
        removeQueryParams?: boolean;
        defaultProtocol?: 'https' | 'http';
    } = {}
): string {
    const {
        removeWww = false,
        removeQueryParams = false,
        defaultProtocol = 'https'
    } = options;

    let normalizedUrl = url.trim();

    // Add protocol if missing
    if (!normalizedUrl.match(/^https?:\/\//i)) {
        normalizedUrl = `${defaultProtocol}://${normalizedUrl}`;
    }

    try {
        const urlObj = new URL(normalizedUrl);

        // Convert to lowercase
        urlObj.protocol = urlObj.protocol.toLowerCase();
        urlObj.hostname = urlObj.hostname.toLowerCase();

        // Remove www. prefix if requested
        if (removeWww && urlObj.hostname.startsWith('www.')) {
            urlObj.hostname = urlObj.hostname.substring(4);
        }

        // Remove query parameters if requested
        if (removeQueryParams) {
            urlObj.search = '';
        }

        // Remove fragment identifier
        urlObj.hash = '';

        // Get the normalized URL
        let result = urlObj.toString();

        // Remove trailing slash (but keep it for root domain)
        if (result.endsWith('/') && urlObj.pathname !== '/') {
            result = result.slice(0, -1);
        }

        return result;

    } catch (error) {
        // If URL parsing fails, return the original with basic cleanup
        console.warn(`Failed to parse URL: ${url}`, error);
        return normalizedUrl
            .toLowerCase()
            .replace(/\/+$/, '') // Remove trailing slashes
            .replace(/#.*$/, ''); // Remove fragments
    }
}

/**
 * Normalize URL specifically for cache key generation
 * Uses stricter normalization for better cache hit rates
 */
export function normalizeUrlForCache(url: string): string {
    return normalizeUrl(url, {
        removeWww: true,
        removeQueryParams: false, // Keep query params as they may affect content
        defaultProtocol: 'https'
    });
}

/**
 * Normalize URL for Lighthouse auditing
 * Preserves query parameters and www prefix as they affect the actual page
 */
export function normalizeUrlForLighthouse(url: string): string {
    return normalizeUrl(url, {
        removeWww: false, // Keep www as it may redirect
        removeQueryParams: false, // Keep query params
        defaultProtocol: 'https'
    });
}

/**
 * Extract a safe filename from a URL
 * Used for storage filenames
 */
export function urlToFilename(url: string): string {
    try {
        const urlObj = new URL(normalizeUrl(url));

        // Get hostname and path
        let filename = urlObj.hostname;

        // Add path if not root
        if (urlObj.pathname && urlObj.pathname !== '/') {
            const pathPart = urlObj.pathname
                .replace(/^\//, '')
                .replace(/\/$/g, '')
                .replace(/\//g, '-');
            filename += `-${pathPart}`;
        }

        // Add query params indicator if present
        if (urlObj.search) {
            filename += '-with-params';
        }

        // Replace dots with dashes (except the last one for extension)
        filename = filename.replace(/\./g, '-');

        // Remove any remaining unsafe characters
        filename = filename.replace(/[^a-z0-9-]/gi, '-');

        // Limit length
        if (filename.length > 100) {
            filename = filename.substring(0, 100);
        }

        return filename;

    } catch (error) {
        // Fallback: sanitize the entire URL
        return url
            .replace(/[^a-z0-9]/gi, '-')
            .substring(0, 50);
    }
}
