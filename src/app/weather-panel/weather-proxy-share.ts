import { Injectable } from '@angular/core';

interface CacheEntry {
  endpoint: string;
  payload: unknown;
  savedAtMs: number;
}

/** Share one in-flight / TTL-cached weather proxy GET across primer + panel. */
@Injectable({ providedIn: 'root' })
export class WeatherProxyShareService {
  private static readonly TTL_MS = 60_000;

  private cache: CacheEntry | null = null;
  private inflight: { endpoint: string; promise: Promise<unknown> } | null = null;

  /** Test hook: drop cached/in-flight proxy state between specs. */
  clear(): void {
    this.cache = null;
    this.inflight = null;
  }

  load<T>(endpoint: string, loader: () => Promise<T>): Promise<T> {
    const trimmed = endpoint.trim();
    const now = Date.now();

    if (
      this.cache &&
      this.cache.endpoint === trimmed &&
      now - this.cache.savedAtMs < WeatherProxyShareService.TTL_MS
    ) {
      return Promise.resolve(this.cache.payload as T);
    }

    if (this.inflight?.endpoint === trimmed) {
      return this.inflight.promise as Promise<T>;
    }

    let promise!: Promise<T>;
    promise = (async () => {
      try {
        const payload = await loader();
        this.cache = { endpoint: trimmed, payload, savedAtMs: Date.now() };
        return payload;
      } finally {
        if (this.inflight?.promise === promise) {
          this.inflight = null;
        }
      }
    })();

    this.inflight = { endpoint: trimmed, promise };
    return promise;
  }
}
