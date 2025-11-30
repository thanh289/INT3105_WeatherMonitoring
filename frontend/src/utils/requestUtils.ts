/**
 * Request utilities for handling rate limiting, timeouts, and retries
 */

interface FetchOptions extends RequestInit {
  timeout?: number;
  maxRetries?: number;
  retryDelay?: number;
}

/**
 * Enhanced fetch with timeout support
 */
export async function fetchWithTimeout(
  url: string,
  options: FetchOptions = {}
): Promise<Response> {
  const { timeout = 10000, ...fetchOptions } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

/**
 * Fetch with automatic retry on 429 (rate limit) and 5xx errors
 */
export async function fetchWithRetry(
  url: string,
  options: FetchOptions = {}
): Promise<Response> {
  const {
    maxRetries = 2,
    retryDelay = 1000,
    timeout = 10000,
    ...fetchOptions
  } = options;

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetchWithTimeout(url, {
        ...fetchOptions,
        timeout,
      });

      // If response is 429 (Too Many Requests), wait and retry
      if (response.status === 429 && attempt < maxRetries) {
        const retryAfter = response.headers.get('Retry-After');
        const waitTime = retryAfter
          ? parseInt(retryAfter) * 1000
          : retryDelay * Math.pow(2, attempt); // Exponential backoff

        console.log(
          `Rate limited (429). Waiting ${waitTime}ms before retry ${attempt + 1}/${maxRetries}`
        );
        await sleep(waitTime);
        continue;
      }

      // If 5xx error (server error), retry
      if (response.status >= 500 && response.status < 600 && attempt < maxRetries) {
        const waitTime = retryDelay * Math.pow(2, attempt);
        console.log(
          `Server error (${response.status}). Retrying in ${waitTime}ms (${attempt + 1}/${maxRetries})`
        );
        await sleep(waitTime);
        continue;
      }

      return response;
    } catch (error) {
      lastError = error as Error;

      // Don't retry on AbortError (user cancelled) or if it's the last attempt
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }

      if (attempt < maxRetries) {
        const waitTime = retryDelay * Math.pow(2, attempt);
        console.log(
          `Request failed: ${lastError.message}. Retrying in ${waitTime}ms (${attempt + 1}/${maxRetries})`
        );
        await sleep(waitTime);
      }
    }
  }

  throw lastError || new Error('Request failed after retries');
}

/**
 * Check if response is rate limited
 */
export function isRateLimited(response: Response): boolean {
  return response.status === 429;
}

/**
 * Get user-friendly error message from response
 */
export async function getErrorMessage(response: Response): Promise<string> {
  if (response.status === 429) {
    const retryAfter = response.headers.get('Retry-After');
    const waitTime = retryAfter
      ? `${retryAfter} seconds`
      : 'a few minutes';
    return `Too many requests. Please wait ${waitTime} and try again.`;
  }

  if (response.status === 503) {
    return 'Service temporarily unavailable. Please try again in a moment.';
  }

  try {
    const data = await response.json();
    return data.error || data.message || `Request failed (${response.status})`;
  } catch {
    return `Request failed with status ${response.status}`;
  }
}

/**
 * Sleep utility
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Throttle parallel requests to avoid overwhelming the server
 */
export async function throttleRequests<T>(
  requests: Array<() => Promise<T>>,
  concurrency: number = 3,
  delayBetweenBatches: number = 100
): Promise<T[]> {
  const results: T[] = [];
  
  for (let i = 0; i < requests.length; i += concurrency) {
    const batch = requests.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map(fn => fn()));
    results.push(...batchResults);
    
    // Add delay between batches to avoid spike
    if (i + concurrency < requests.length) {
      await sleep(delayBetweenBatches);
    }
  }
  
  return results;
}

/**
 * Create a debounced function
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null;

  return function executedFunction(...args: Parameters<T>) {
    const later = () => {
      timeout = null;
      func(...args);
    };

    if (timeout) {
      clearTimeout(timeout);
    }
    timeout = setTimeout(later, wait);
  };
}
