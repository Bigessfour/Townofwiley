import type { ClerkFormFieldDefinition } from './cms-clerk-task-form-fields';

export interface ClerkSavePreviewLine {
  label: string;
  value: string;
  changed: boolean;
}

function formatPreviewValue(
  field: ClerkFormFieldDefinition,
  raw: string | boolean | undefined,
): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (field.type === 'checkbox') {
    return raw === true ? 'Yes — show on website' : 'No — hidden from website';
  }
  if (typeof raw === 'boolean') {
    return raw ? 'Yes' : 'No';
  }
  const text = String(raw).trim();
  if (!text) {
    return null;
  }
  if (field.type === 'select' && field.options?.length) {
    const match = field.options.find((option) => option.value === text);
    if (match?.label) {
      return match.label;
    }
  }
  if (field.type === 'textarea' && text.length > 160) {
    return `${text.slice(0, 157)}…`;
  }
  return text;
}

export function buildClerkSavePreviewLines(
  fields: readonly ClerkFormFieldDefinition[],
  current: Readonly<Record<string, string | boolean>>,
  baseline: Readonly<Record<string, string | boolean>> | null,
  editing: boolean,
): ClerkSavePreviewLine[] {
  const lines: ClerkSavePreviewLine[] = [];

  for (const field of fields) {
    const value = formatPreviewValue(field, current[field.name]);
    if (!value) {
      continue;
    }
    const baseRaw = baseline?.[field.name];
    const changed =
      !editing || baseline == null
        ? true
        : formatPreviewValue(field, baseRaw) !== formatPreviewValue(field, current[field.name]);
    if (editing && baseline != null && !changed) {
      continue;
    }
    lines.push({
      label: field.label,
      value,
      changed,
    });
  }

  return lines;
}

/** Clerk-facing outcome after save — never claim “on the website” for drafts or hidden rows. */
export function describeClerkSaveVisibility(
  formValues: Readonly<Record<string, string | boolean>>,
): string {
  const status =
    typeof formValues['publishStatus'] === 'string'
      ? formValues['publishStatus'].trim().toLowerCase()
      : '';
  if (status === 'draft') {
    return 'Saved as a draft — only staff preview can see it.';
  }
  if (formValues['active'] === false) {
    return 'Saved and hidden from the public website.';
  }
  const publishAt =
    typeof formValues['publishAt'] === 'string' ? formValues['publishAt'].trim() : '';
  if (publishAt) {
    const when = Date.parse(publishAt);
    if (!Number.isNaN(when) && when > Date.now()) {
      return `Saved and scheduled — public after ${publishAt}.`;
    }
  }
  return 'Saved — it usually appears on the public website within about one minute.';
}
