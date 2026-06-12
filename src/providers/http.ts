import type { ProviderId } from '../domain/ids.js';
import { cache } from '../util/cache.js';
import { ProviderError } from './types.js';

export interface HttpOptions {
  /** Query string params. */
  query?: Record<string, string | number | undefined>;
  /** Extra headers (auth headers are usually set per-client). */
  headers?: Record<string, string>;
  /** Cache TTL in seconds; 0 disables caching for this call. */
  cacheTtl?: number;
  /** Request timeout in ms (default 12000). */
  timeoutMs?: number;
  /** Max retry attempts for 429/5xx/network (default 2). */
  retries?: number;
}

function buildUrl(base: string, path: string, query?: HttpOptions['query']): string {
  const url = new URL(path.replace(/^\//, ''), base.endsWith('/') ? base : base + '/');
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Per-provider JSON HTTP client. Handles timeout, retry-with-backoff, response
 * caching (with single-flight de-dup) and uniform error mapping. Adapters build
 * one of these with their base URL + auth header and call `getJson`.
 */
export class HttpClient {
  constructor(
    private readonly provider: ProviderId,
    private readonly baseUrl: string,
    private readonly defaultHeaders: Record<string, string> = {},
  ) {}

  async getJson<T>(path: string, opts: HttpOptions = {}): Promise<T> {
    const url = buildUrl(this.baseUrl, path, opts.query);
    const ttl = opts.cacheTtl ?? 0;
    const key = `${this.provider} GET ${url}`;
    const exec = () => this.fetchWithRetry<T>(url, opts);
    return ttl > 0 ? cache.wrap(key, ttl, exec) : exec();
  }

  private async fetchWithRetry<T>(url: string, opts: HttpOptions): Promise<T> {
    const retries = opts.retries ?? 2;
    const timeoutMs = opts.timeoutMs ?? 12000;
    let lastErr: unknown;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: { Accept: 'application/json', ...this.defaultHeaders, ...opts.headers },
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (res.status === 429 || res.status >= 500) {
          // Transient: honor Retry-After if present, else exponential backoff.
          if (attempt < retries) {
            const ra = Number(res.headers.get('retry-after'));
            await sleep(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 300 * 2 ** attempt);
            continue;
          }
          throw new ProviderError(this.provider, res.status, `${res.status} from ${this.provider}`, true);
        }

        if (!res.ok) {
          const body = await safeText(res);
          throw new ProviderError(this.provider, res.status, `${res.status} from ${this.provider}: ${body.slice(0, 200)}`);
        }

        return (await res.json()) as T;
      } catch (err) {
        lastErr = err;
        if (err instanceof ProviderError && !err.retryable) throw err;
        // Network/timeout: retry with backoff, then give up.
        if (attempt < retries) {
          await sleep(300 * 2 ** attempt);
          continue;
        }
      }
    }
    if (lastErr instanceof ProviderError) throw lastErr;
    throw new ProviderError(this.provider, 0, `Network error calling ${this.provider}: ${String(lastErr)}`, true);
  }
}

async function safeText(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch {
    return '';
  }
}
