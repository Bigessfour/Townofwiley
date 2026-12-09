import { isEphemeralCmsAssetUrl } from '../cms-public-asset-url';
import { LEADERSHIP_ROSTER_GROUP_MAYOR_COUNCIL } from '../leadership-roster-group-ids';
import { LEADERSHIP_GROUP_FORM_OPTIONS } from '../leadership-roster-seed';
import { siteCopyKeySelectOptions } from '../site-copy-overrides';
import {
  datetimeLocalToIso,
  isoToDateInput,
  isoToDatetimeLocal,
} from './cms-clerk-datetime-fields';
import { applyClerkTaskFieldLayout } from './cms-clerk-task-field-layout';
import type { ClerkCmsTaskId } from './cms-clerk-tasks';
import type { ClerkUploadFieldValue } from './cms-clerk-upload-field';

export type ClerkFormFieldType =
  | 'text'
  | 'textarea'
  | 'richtext'
  | 'checkbox'
  | 'number'
  | 'date'
  | 'datetime'
  | 'fileOrUrl'
  | 'select';

export interface ClerkFormFieldOption {
  value: string;
  label: string;
}

export interface ClerkFormFieldDefinition {
  name: string;
  label: string;
  help?: string;
  /** Section heading in the record editor (plain English). */
  group?: string;
  /** Shown under the label — where residents will see this value. */
  previewHint?: string;
  /** Rendered inside “Optional fields” — safe to skip for routine edits. */
  optional?: boolean;
  required?: boolean;
  /**
   * Clerk-facing next step when this required field is empty.
   * Shown as guidance (not an error). Prefer “Next step: …” wording.
   */
  requiredMessage?: string;
  type?: ClerkFormFieldType;
  placeholder?: string;
  options?: ClerkFormFieldOption[];
  accept?: string;
  uploadSectionId?: string;
  /** After presigned upload: store S3 key (newsletter PDF) or public HTTPS URL (hero photo). */
  uploadValue?: ClerkUploadFieldValue;
}

/** PrimeNG form fields for every clerk CMS task (create + edit via AppSync). */
export const CLERK_TASK_FORM_FIELDS: Record<ClerkCmsTaskId, ClerkFormFieldDefinition[]> = {
  'post-notice': [
    {
      name: 'title',
      label: 'Notice headline (shown on /news)',
      required: true,
    },
    {
      name: 'detail',
      label: 'Notice message',
      type: 'richtext',
      required: true,
      requiredMessage:
        'Next step: type the notice in Notice message (the large box), then click Save to website again. For a newsletter PDF only: set Notice type to Newsletter, upload the PDF, then save.',
      help: 'Required for short notices. Use bold, lists, and links. Keep it short — this is not a full page builder. Newsletter PDFs can use a one-line summary here.',
    },
    {
      name: 'date',
      label: 'Date shown on the notice',
      type: 'date',
      help: 'The date residents see next to this notice.',
    },
    {
      name: 'announcementKind',
      label: 'Notice type',
      type: 'select',
      options: [
        { value: '', label: 'Short notice (bulletin)' },
        { value: 'newsletter', label: 'Newsletter (PDF on /news)' },
      ],
      help: 'Newsletter publishes the PDF on /news; short notices appear in the /news bulletin list.',
    },
    {
      name: 'attachmentKey',
      label: 'Newsletter PDF file',
      type: 'fileOrUrl',
      accept: 'application/pdf',
      uploadSectionId: 'newsletter',
      uploadValue: 'storageKey',
      help: 'Only for Newsletter type — upload a PDF or paste the storage file code (documents/newsletter/…).',
    },
    {
      name: 'priority',
      label: 'Sort order (lower number = higher on the list)',
      type: 'number',
      help: '1 appears before 2 among short notices.',
    },
    {
      name: 'imageUrl',
      label: 'Optional photo or web page (https://)',
      help: 'Paste a photo (.png, .jpg, .webp) to show on the card, or a webpage such as an ArcGIS StoryMap. Webpages open in a new tab — they are not shown as pictures.',
    },
    {
      name: 'publishStatus',
      label: 'Publish status',
      type: 'select',
      options: [
        { value: 'published', label: 'Published (visible when Show on website is on)' },
        { value: 'draft', label: 'Draft (hidden from public site)' },
      ],
      help: 'Draft stays off the public site even if Show on website is checked. New notices start as Draft — choose Published when ready.',
    },
    {
      name: 'publishAt',
      label: 'Publish after (optional)',
      type: 'datetime',
      help: 'When set, the notice appears only after this date/time. Leave blank to publish immediately once status is Published.',
    },
    { name: 'active', label: 'Show on website', type: 'checkbox' },
  ],
  'add-meeting': [
    { name: 'title', label: 'Meeting or Event Title', required: true },
    {
      name: 'start',
      label: 'Start Date & Time',
      type: 'datetime',
      required: true,
      help: 'When the meeting begins',
    },
    { name: 'end', label: 'End Date & Time', type: 'datetime' },
    { name: 'location', label: 'Location', placeholder: 'Town Hall or Zoom link' },
    { name: 'description', label: 'Description or Details', type: 'textarea' },
    { name: 'active', label: 'Show on website', type: 'checkbox' },
  ],
  homepage: [
    {
      name: 'townName',
      label: 'Town name (browser tab and headings)',
      required: true,
    },
    {
      name: 'heroImageUrl',
      label: 'Large homepage photo (top of /)',
      type: 'fileOrUrl',
      accept: 'image/jpeg,image/png,image/webp,image/gif',
      uploadSectionId: 'cms-uploads/hero',
      uploadValue: 'publicUrl',
      placeholder: 'https://townofwiley.gov/media/cms/hero/your-photo.webp',
      help: 'Choose a photo from this computer (recommended). Wait for the web address to fill in as https://townofwiley.gov/media/cms/hero/… — then click Save. Temporary S3 links are rejected. Leave blank for the default Town photo.',
    },
    {
      name: 'heroTitle',
      label: 'Headline on the large photo',
      help: 'Short title over the hero image.',
    },
    {
      name: 'heroMessage',
      label: 'Message on the large photo',
      type: 'textarea',
      help: 'One or two sentences on the hero image.',
    },
    {
      name: 'heroSubtext',
      label: 'Small line under hero message (optional)',
    },
    {
      name: 'heroEyebrow',
      label: 'Tiny label above hero headline (optional)',
      help: 'Example: “Welcome to Wiley”.',
    },
    {
      name: 'heroStatus',
      label: 'Status line on hero (optional)',
      help: 'Example: “Town offices open today”.',
    },
    {
      name: 'welcomeLabel',
      label: 'Welcome section kicker (small label)',
    },
    {
      name: 'welcomeHeading',
      label: 'Welcome section main heading',
    },
    {
      name: 'welcomeBody',
      label: 'Welcome section paragraph',
      type: 'textarea',
    },
    {
      name: 'welcomeCaption',
      label: 'Caption under welcome text (optional)',
    },
    {
      name: 'officeHours',
      label: 'Office hours line on homepage (optional)',
      placeholder: 'Monday–Friday 8am–5pm',
    },
    {
      name: 'address',
      label: 'Address line on homepage (optional)',
      help: 'Town Hall address on /contact is changed from Update the Contact page, not here.',
    },
    { name: 'phone', label: 'Phone line on homepage (optional)' },
    { name: 'email', label: 'Email line on homepage (optional)' },
    {
      name: 'pageTitle',
      label: 'Browser tab title for homepage',
    },
    {
      name: 'metaDescription',
      label: 'Search engine description (meta)',
      type: 'textarea',
      help: 'Optional. Until AppSync has metaDescription, prefer SiteCopy key siteMetaDescription under Change menu labels.',
    },
  ],
  'homepage-tasks': [
    { name: 'titleEn', label: 'Title (English)', required: true },
    { name: 'titleEs', label: 'Title (Spanish)', help: 'Optional — English used if blank.' },
    {
      name: 'descriptionEn',
      label: 'Description (English)',
      type: 'textarea',
      required: true,
    },
    {
      name: 'descriptionEs',
      label: 'Description (Spanish)',
      type: 'textarea',
      help: 'Optional — English used if blank.',
    },
    { name: 'noteEn', label: 'Small note (English)' },
    { name: 'noteEs', label: 'Small note (Spanish)' },
    {
      name: 'href',
      label: 'Link path',
      required: true,
      placeholder: '/meetings or /services#issue-report',
      help: 'Internal path starting with /',
    },
    { name: 'displayOrder', label: 'Sort order (number)', type: 'number' },
    { name: 'active', label: 'Show on website', type: 'checkbox' },
  ],
  'emergency-banner': [
    {
      name: 'label',
      label: 'Badge text (short word on the strip)',
      required: true,
      placeholder: 'ALERT',
    },
    {
      name: 'title',
      label: 'Alert headline (bold line)',
      required: true,
    },
    {
      name: 'detail',
      label: 'Alert details (longer message)',
      type: 'textarea',
      required: true,
    },
    {
      name: 'linkLabel',
      label: 'Button text (optional)',
      help: 'Only if you add a link below.',
    },
    {
      name: 'linkHref',
      label: 'Button link (full https://, optional)',
    },
    { name: 'enabled', label: 'Show emergency strip on site', type: 'checkbox' },
  ],
  'update-contacts': [
    {
      name: 'id',
      label: 'New row id (only when adding)',
      required: true,
      placeholder: 'city-clerk',
      help: 'Leave this alone when editing. Prefer Edit on an existing Clerk or Superintendent row.',
    },
    {
      name: 'label',
      label: 'Card heading residents see',
      required: true,
      help: 'Example: Town Information or City Clerk.',
    },
    {
      name: 'value',
      label: 'Main phone number or name line',
      required: true,
    },
    {
      name: 'detail',
      label: 'Extra sentence under the main line',
      type: 'textarea',
      required: true,
    },
    {
      name: 'href',
      label: 'Email or phone link (mailto: or tel:)',
      help: 'Example: mailto:clerk@townofwiley.gov',
    },
    {
      name: 'linkLabel',
      label: 'Clickable text residents see',
      help: 'Usually the email address itself.',
    },
    {
      name: 'displayOrder',
      label: 'Sort order among contact rows (number)',
      type: 'number',
    },
  ],
  'update-leadership': [
    {
      name: 'groupId',
      label: 'List to update',
      required: true,
      type: 'select',
      options: [...LEADERSHIP_GROUP_FORM_OPTIONS],
      help: 'Elected Officials appear at /contact#leadership. Town Administration lines appear in the Town Administration card.',
    },
    {
      name: 'lineEn',
      label: 'Name line (English)',
      required: true,
      help: 'Include role and name, e.g. Deputy City Clerk - Paige Lindo or City Clerk - Deb Dillon. To replace “To Be Announced”, Edit that existing row instead of adding a new one.',
    },
    {
      name: 'lineEs',
      label: 'Name line (Spanish)',
      help: 'Optional — if left blank, English is copied automatically when saving.',
    },
    { name: 'active', label: 'Show on website', type: 'checkbox' },
  ],
  'business-directory': [
    { name: 'name', label: 'Business name', required: true },
    { name: 'phone', label: 'Phone' },
    { name: 'address', label: 'Address', type: 'textarea' },
    { name: 'website', label: 'Website (https://)' },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'imageUrl', label: 'Image URL (https://)' },
    { name: 'displayOrder', label: 'Sort order (number)', type: 'number' },
    { name: 'active', label: 'Show on website', type: 'checkbox' },
  ],
  'external-news': [
    { name: 'title', label: 'Headline', required: true },
    { name: 'url', label: 'News link (https://)', required: true },
    { name: 'source', label: 'Source name (e.g. local paper)' },
    { name: 'displayOrder', label: 'Sort order (number)', type: 'number' },
    { name: 'active', label: 'Show on website', type: 'checkbox' },
  ],
  'update-contact-page': [],
  'edit-site-copy': [
    {
      name: 'key',
      label: 'Which text to change',
      required: true,
      type: 'select',
      options: siteCopyKeySelectOptions(),
      help: 'Pick the menu name or heading. Town Hall address, phone, and hours are on Update the Contact page.',
    },
    {
      name: 'valueEn',
      label: 'English text residents see',
      required: true,
    },
    {
      name: 'valueEs',
      label: 'Spanish text residents see (optional)',
      help: 'Leave blank to use English for both languages.',
    },
    {
      name: 'description',
      label: 'Note for clerks (not shown on website)',
      type: 'textarea',
      help: 'Example: “Mega menu label for Services”.',
    },
    {
      name: 'displayOrder',
      label: 'Sort order in admin lists (number)',
      type: 'number',
    },
    { name: 'active', label: 'Use this text on the live website', type: 'checkbox' },
  ],
  'manage-community-calendar': [],
  'upload-meeting-documents': [],
};

export function clerkTaskFormFields(taskId: ClerkCmsTaskId): ClerkFormFieldDefinition[] {
  const base = CLERK_TASK_FORM_FIELDS[taskId] ?? [];
  return applyClerkTaskFieldLayout(taskId, base);
}

export function clerkTaskHasForm(taskId: ClerkCmsTaskId): boolean {
  return clerkTaskFormFields(taskId).length > 0;
}

/** @deprecated Use clerkTaskHasForm */
export function clerkTaskHasDynamicForm(taskId: ClerkCmsTaskId): boolean {
  return clerkTaskHasForm(taskId);
}

export function todayDateInputValue(): string {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function defaultDynamicFormValues(
  fields: ClerkFormFieldDefinition[],
  options?: { taskId?: ClerkCmsTaskId; lockedGroupId?: string },
): Record<string, string | boolean> {
  const values: Record<string, string | boolean> = {};
  for (const field of fields) {
    if (field.type === 'checkbox') {
      // New notices stay off the public site until the clerk opts in.
      values[field.name] =
        options?.taskId === 'post-notice' && field.name === 'active' ? false : true;
      continue;
    }
    if (field.name === 'townName') {
      values[field.name] = 'Town of Wiley';
      continue;
    }
    if (options?.taskId === 'post-notice' && field.name === 'date') {
      values[field.name] = todayDateInputValue();
      continue;
    }
    if (options?.taskId === 'post-notice' && field.name === 'publishStatus') {
      values[field.name] = 'draft';
      continue;
    }
    if (field.name === 'groupId') {
      values[field.name] =
        options?.lockedGroupId?.trim() ||
        (options?.taskId === 'update-leadership' ? LEADERSHIP_ROSTER_GROUP_MAYOR_COUNCIL : '');
      continue;
    }
    values[field.name] = '';
  }
  return values;
}

export function applyPostNoticeAttachmentDefaults(
  values: Record<string, string | boolean>,
): Record<string, string | boolean> {
  const attachmentKey =
    typeof values['attachmentKey'] === 'string' ? values['attachmentKey'].trim() : '';
  const announcementKind =
    typeof values['announcementKind'] === 'string' ? values['announcementKind'].trim() : '';

  if (attachmentKey && !announcementKind) {
    return { ...values, announcementKind: 'newsletter' };
  }

  return values;
}

export function recordToFormValues(
  fields: ClerkFormFieldDefinition[],
  record: Record<string, unknown>,
): Record<string, string | boolean> {
  const values = defaultDynamicFormValues(fields);
  for (const field of fields) {
    const raw = record[field.name];
    if (field.type === 'checkbox') {
      values[field.name] = raw === true;
      continue;
    }
    if (raw == null) {
      continue;
    }
    if (field.name === 'keywords' && Array.isArray(raw)) {
      values[field.name] = raw.map(String).join(', ');
      continue;
    }
    if (field.type === 'datetime') {
      values[field.name] = isoToDatetimeLocal(String(raw));
      continue;
    }
    if (field.type === 'date') {
      values[field.name] = isoToDateInput(String(raw));
      continue;
    }
    values[field.name] = String(raw);
  }
  return values;
}

/** Soft validation feedback for clerks — catch and show as guidance, not an error. */
export class ClerkFormGuidanceError extends Error {
  override readonly name = 'ClerkFormGuidanceError';

  constructor(
    message: string,
    readonly fieldName?: string,
  ) {
    super(message);
  }
}

/** Treat empty rich-text shells (`<p></p>`, `<p><br></p>`) as blank. */
export function isBlankClerkFieldText(
  field: Pick<ClerkFormFieldDefinition, 'type'>,
  value: string,
): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return true;
  }
  if (field.type !== 'richtext') {
    return false;
  }
  const plain = trimmed
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length === 0;
}

function isPostNoticeDetailOptional(raw: Record<string, string | boolean>): boolean {
  const kind = typeof raw['announcementKind'] === 'string' ? raw['announcementKind'].trim() : '';
  const pdf = typeof raw['attachmentKey'] === 'string' ? raw['attachmentKey'].trim() : '';
  return kind === 'newsletter' && pdf.length > 0;
}

function requiredFieldGuidance(field: ClerkFormFieldDefinition): string {
  if (field.requiredMessage) {
    return field.requiredMessage;
  }
  return `Next step: fill in “${field.label}”, then click Save to website again.`;
}

export function formValuesToMutationInput(
  fields: ClerkFormFieldDefinition[],
  raw: Record<string, string | boolean>,
  editingId?: string | null,
): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  if (editingId) {
    input['id'] = editingId;
  }

  for (const field of fields) {
    const value = raw[field.name];
    if (field.type === 'checkbox') {
      input[field.name] = value === true;
      continue;
    }
    const text = typeof value === 'string' ? value.trim() : '';
    if (isBlankClerkFieldText(field, text)) {
      const detailOptional =
        field.name === 'detail' && isPostNoticeDetailOptional(raw);
      if (field.required && !editingId && !detailOptional) {
        throw new ClerkFormGuidanceError(requiredFieldGuidance(field), field.name);
      }
      // Allow clearing optional hero photo back to the site default.
      if (field.name === 'heroImageUrl' && editingId) {
        input[field.name] = null;
      }
      continue;
    }
    if (field.name === 'id' && !editingId) {
      input['id'] = text;
      continue;
    }
    if (field.uploadValue === 'publicUrl' || field.name === 'heroImageUrl') {
      if (isEphemeralCmsAssetUrl(text)) {
        throw new ClerkFormGuidanceError(
          `Next step: for “${field.label}”, choose the photo again from this computer, or clear the field and Save to use the default Town photo. Temporary S3 links cannot be saved.`,
          field.name,
        );
      }
    }
    if (field.type === 'number') {
      const parsed = Number(text);
      if (Number.isNaN(parsed)) {
        throw new ClerkFormGuidanceError(
          `Next step: enter a number in “${field.label}”, then click Save again.`,
          field.name,
        );
      }
      input[field.name] = parsed;
    } else if (field.name === 'keywords') {
      input[field.name] = text
        .split(',')
        .map((keyword) => keyword.trim())
        .filter(Boolean);
    } else if (field.type === 'datetime') {
      input[field.name] = datetimeLocalToIso(text);
    } else {
      input[field.name] = text;
    }
  }

  return input;
}
