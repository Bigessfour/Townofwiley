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

  async load<T>(endpoint: string, loader: () => Promise<T>): Promise<T> {
    const trimmed = endpoint.trim();
    const now = Date.now();

    if (
      this.cache &&
      this.cache.endpoint === trimmed &&
      now - this.cache.savedAtMs < WeatherProxyShareService.TTL_MS
    ) {
      return this.cache.payload as T;
    }

    if (this.inflight?.endpoint === trimmed) {
      return this.inflight.promise as Promise<T>;
    }

    const promise = loader()
      .then((payload) => {
        this.cache = { endpoint: trimmed, payload, savedAtMs: Date.now() };
        return payload;
      })
      .finally(() => {
        if (this.inflight?.promise === promise) {
          this.inflight = null;
        }
      });

    this.inflight = { endpoint: trimmed, promise };
    return promise as Promise<T>;
  }
}
