import type { TopTask } from '../app-copy';

/** AppSync HomepageTask row (EN/ES fields). */
export interface HomepageTaskRecord {
  id: string;
  titleEn: string;
  titleEs?: string | null;
  descriptionEn: string;
  descriptionEs?: string | null;
  noteEn?: string | null;
  noteEs?: string | null;
  href: string;
  displayOrder?: number | null;
  active: boolean;
}

function pickLang(
  language: string,
  en: string | null | undefined,
  es: string | null | undefined,
): string {
  const english = (en ?? '').trim();
  const spanish = (es ?? '').trim();
  if (language === 'es' && spanish) {
    return spanish;
  }
  return english;
}

/** Active HomepageTask rows → TopTask cards for the homepage. Empty when CMS has no active rows. */
export function homepageTasksFromCms(
  records: readonly HomepageTaskRecord[],
  language: string,
): TopTask[] {
  return records
    .filter((row) => row.active)
    .map((row) => ({
      row,
      order: typeof row.displayOrder === 'number' ? row.displayOrder : Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => a.order - b.order || a.row.titleEn.localeCompare(b.row.titleEn))
    .map(({ row }) => {
      const title = pickLang(language, row.titleEn, row.titleEs);
      const description = pickLang(language, row.descriptionEn, row.descriptionEs);
      const note = pickLang(language, row.noteEn, row.noteEs);
      const href = (row.href ?? '').trim();
      return { title, description, note, href };
    })
    .filter((task) => task.title && task.description && task.href);
}
