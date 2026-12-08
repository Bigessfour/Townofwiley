import { afterEach, describe, expect, it, vi } from 'vitest';
import { scheduleFragmentScrollWithRetry } from './fragment-scroll';

describe('scheduleFragmentScrollWithRetry', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('retries until the fragment target exists (FullCalendar-style late mount)', () => {
    vi.useFakeTimers();
    const scrollIntoView = vi.fn();

    scheduleFragmentScrollWithRetry('#calendar', 5);

    vi.advanceTimersByTime(0);
    expect(scrollIntoView).not.toHaveBeenCalled();

    const target = document.createElement('section');
    target.id = 'calendar';
    target.scrollIntoView = scrollIntoView;
    document.body.appendChild(target);

    vi.advanceTimersByTime(100);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });
});
