import { describe, expect, it } from 'vitest';
import { homepageTasksFromCms, type HomepageTaskRecord } from './homepage-task-from-cms';

const ROWS: HomepageTaskRecord[] = [
  {
    id: '2',
    titleEn: 'Pay bill',
    titleEs: 'Pagar factura',
    descriptionEn: 'Pay utilities',
    descriptionEs: 'Pagar servicios',
    noteEn: 'Online',
    noteEs: 'En linea',
    href: '/pay-bill',
    displayOrder: 2,
    active: true,
  },
  {
    id: '1',
    titleEn: 'Meetings',
    descriptionEn: 'See agendas',
    href: '/meetings',
    displayOrder: 1,
    active: true,
  },
  {
    id: 'x',
    titleEn: 'Hidden',
    descriptionEn: 'Nope',
    href: '/news',
    displayOrder: 0,
    active: false,
  },
];

describe('homepageTasksFromCms', () => {
  it('sorts active rows and maps English', () => {
    const tasks = homepageTasksFromCms(ROWS, 'en');
    expect(tasks).toHaveLength(2);
    expect(tasks[0]?.title).toBe('Meetings');
    expect(tasks[1]?.title).toBe('Pay bill');
    expect(tasks[1]?.note).toBe('Online');
  });

  it('prefers Spanish when present', () => {
    const tasks = homepageTasksFromCms(ROWS, 'es');
    expect(tasks[1]?.title).toBe('Pagar factura');
    expect(tasks[0]?.title).toBe('Meetings');
  });
});
