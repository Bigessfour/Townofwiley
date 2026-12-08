import { describe, expect, it, vi } from 'vitest';
import { WeatherProxyShareService } from './weather-proxy-share';

describe('WeatherProxyShareService', () => {
  it('dedupes concurrent proxy GETs for the same endpoint', async () => {
    const service = new WeatherProxyShareService();
    let calls = 0;
    const loader = vi.fn(async () => {
      calls += 1;
      await Promise.resolve();
      return { alerts: [], periods: [{ name: 'Today' }] };
    });

    const [a, b] = await Promise.all([
      service.load('https://weather.example/proxy', loader),
      service.load('https://weather.example/proxy', loader),
    ]);

    expect(calls).toBe(1);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
  });

  it('reuses a fresh cached payload without calling the loader again', async () => {
    const service = new WeatherProxyShareService();
    const loader = vi.fn(async () => ({ ok: true }));

    await service.load('https://weather.example/proxy', loader);
    await service.load('https://weather.example/proxy', loader);

    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('clear drops cache so the next load hits the loader again', async () => {
    const service = new WeatherProxyShareService();
    const loader = vi.fn(async () => ({ ok: true }));

    await service.load('https://weather.example/proxy', loader);
    service.clear();
    await service.load('https://weather.example/proxy', loader);

    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('bypassCache forces a new GET even while the TTL is warm', async () => {
    const service = new WeatherProxyShareService();
    const loader = vi.fn(async () => ({ ok: true }));

    await service.load('https://weather.example/proxy', loader);
    await service.load('https://weather.example/proxy', loader, { bypassCache: true });

    expect(loader).toHaveBeenCalledTimes(2);
  });
});
