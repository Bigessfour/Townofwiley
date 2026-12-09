import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  effect,
  HostListener,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { OrderListModule } from 'primeng/orderlist';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { EditorModule } from 'primeng/editor';
import { TextareaModule } from 'primeng/textarea';
import { StaffAuthService } from '../auth/staff-auth.service';
import { CmsGenericModelAdminService } from '../cms-generic-model-admin.service';
import { isEphemeralCmsAssetUrl } from '../cms-public-asset-url';
import {
  CmsSiteSettingsAdminService,
  type SiteSettingsInput,
} from '../cms-site-settings-admin.service';
import { DocumentUploadService } from '../document-upload.service';
import {
  buildLeadershipInsertOptions,
  LEADERSHIP_INSERT_BOTTOM,
  prepareLeadershipRosterMutationInput,
  resolveLeadershipInsertIndex,
} from '../leadership-roster-admin';
import { electedRosterMissingMayorLine } from '../leadership-roster-mayor-check';
import { leadershipGroupLabel } from '../leadership-roster-seed';
import {
  LocalizedCmsContentStore,
  OFFICIAL_CONTACT_ID_CITY_CLERK,
  OFFICIAL_CONTACT_ID_TOWN_INFORMATION,
} from '../site-cms-content';
import { siteCopyKeySelectOptions, siteCopyPlainLabel } from '../site-copy-overrides';
import {
  applyPostNoticeAttachmentDefaults,
  clerkTaskFormFields,
  defaultDynamicFormValues,
  ClerkFormGuidanceError,
  formValuesToMutationInput,
  recordToFormValues,
  type ClerkFormFieldDefinition,
} from './cms-clerk-task-form-fields';
import { buildClerkTaskLiveLink, TASKS_WITHOUT_LIVE_LINK } from './cms-clerk-task-live-link';
import { clerkTaskById, type ClerkCmsTaskId } from './cms-clerk-tasks';
import type { ClerkRecordEditorOptions } from './cms-clerk-record-editor-options';
import { clerkUploadImagePreviewUrl, resolveClerkUploadFieldValue } from './cms-clerk-upload-field';
import { CMS_SINGLETON_MODELS, cmsRecordSummaryLabel } from './cms-model-admin-fields';
import { cmsOrderedEditorConfig, type CmsOrderedEditorConfig } from './cms-model-inventory';
import { buildClerkSavePreviewLines, describeClerkSaveVisibility } from './cms-clerk-save-preview';
import {
  clerkFormSectionTrack,
  clerkFormSections,
  type ClerkFormSection,
} from './cms-clerk-form-field-layout';
import { resolveFieldPreviewHint } from './cms-clerk-task-field-layout';
import { confirmClerkSensitiveSave } from './cms-clerk-sensitive-save';
import { CmsSitecopySaveMockComponent } from './cms-sitecopy-save-mock.component';
import { resolveOrderListAfterReorder } from './cms-order-list-reorder';

@Component({
  selector: 'app-cms-clerk-record-editor',
  imports: [
    NgTemplateOutlet,
    FormsModule,
    ButtonModule,
    CmsSitecopySaveMockComponent,
    CheckboxModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    OrderListModule,
    SelectModule,
    TableModule,
    TextareaModule,
    EditorModule,
  ],
  templateUrl: './cms-clerk-record-editor.component.html',
  styleUrl: './cms-clerk-record-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CmsClerkRecordEditorComponent implements OnInit {
  readonly taskId = input<ClerkCmsTaskId | null>(null);
  readonly editorOptions = input<ClerkRecordEditorOptions | undefined>(undefined);

  private readonly staffAuth = inject(StaffAuthService);
  private readonly genericModel = inject(CmsGenericModelAdminService);
  private readonly siteSettings = inject(CmsSiteSettingsAdminService);
  private readonly cmsStore = inject(LocalizedCmsContentStore);
  private readonly messages = inject(MessageService);
  private readonly documentUploads = inject(DocumentUploadService);
  private readonly cdr = inject(ChangeDetectorRef);

  protected readonly isSignedIn = this.staffAuth.isStaff;
  protected readonly recordsLoading = signal(false);
  protected readonly records = signal<Record<string, unknown>[]>([]);
  protected readonly editingId = signal<string | null>(null);
  protected readonly formValues = signal<Record<string, string | boolean>>({});
  protected readonly baselineFormValues = signal<Record<string, string | boolean> | null>(null);
  protected readonly submitting = signal(false);
  protected readonly deleting = signal(false);
  protected readonly submitResult = signal<string | null>(null);
  /** Soft next-step guidance (missing field, etc.) — not an error state. */
  protected readonly submitGuidance = signal<string | null>(null);
  protected readonly guidanceFieldName = signal<string | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly orderedList = signal<Record<string, unknown>[]>([]);
  protected readonly reordering = signal(false);
  protected readonly fileUploadingField = signal<string | null>(null);
  protected readonly fileUploadError = signal<string | null>(null);
  protected readonly leadershipInsertPosition = signal(LEADERSHIP_INSERT_BOTTOM);
  /**
   * AppSync record id from the most recent successful create / update / reorder. Drives the
   * post-save "See on live site" deep link built by `buildClerkTaskLiveLink`. Cleared whenever the
   * clerk starts a new entry, switches tasks, or opens a different existing record for editing.
   */
  private readonly lastSavedId = signal<string | null>(null);
  /**
   * Form values captured at the moment of the last successful save. The link builder uses
   * `announcementKind` (post-notice) and `groupId` (update-leadership) to branch on the URL.
   */
  private readonly lastSavedFormValues = signal<Readonly<Record<string, string | boolean>>>({});

  protected readonly task = computed(() => {
    const id = this.taskId();
    return id ? clerkTaskById(id) : undefined;
  });

  protected readonly fields = computed(() => {
    const id = this.taskId();
    const all = id ? clerkTaskFormFields(id) : [];
    const options = this.editorOptions();
    let next = all;
    if (id === 'edit-site-copy') {
      next = next.map((field) => {
        if (field.name !== 'key') {
          return field;
        }
        return {
          ...field,
          type: 'select' as const,
          options: siteCopyKeySelectOptions(options?.allowedSiteCopyKeys),
        };
      });
    }
    if (id === 'update-contacts' && this.editingId()) {
      return next.filter((field) => field.name !== 'id');
    }
    return next;
  });

  protected readonly displayFields = computed(() => {
    const options = this.editorOptions();
    let next = this.fields();
    if (options?.lockedGroupId) {
      next = next.filter((field) => field.name !== 'groupId');
    }
    if (options?.visibleFieldNames?.length && this.editingId()) {
      const allowed = new Set(options.visibleFieldNames);
      next = next.filter((field) => allowed.has(field.name));
    }
    return next;
  });

  protected readonly formPurpose = computed(() => {
    const override = this.editorOptions()?.purposeOverride;
    if (override !== undefined) {
      return override;
    }
    return this.task()?.shortDescription ?? '';
  });

  protected readonly formSections = computed(() => clerkFormSections(this.displayFields()));

  protected readonly isSingleton = computed(() => {
    const active = this.task();
    return active ? CMS_SINGLETON_MODELS.has(active.model) : false;
  });

  protected readonly orderedConfig = computed((): CmsOrderedEditorConfig | undefined => {
    const active = this.task();
    return active ? cmsOrderedEditorConfig(active.model) : undefined;
  });

  protected readonly isOrderedEditor = computed(() => Boolean(this.orderedConfig()));

  protected readonly visibleRecords = computed(() => {
    const match = this.editorOptions()?.recordMatch;
    const keys = this.editorOptions()?.allowedSiteCopyKeys;
    let items = this.records();
    if (match) {
      items = items.filter((record) => match(record));
    }
    if (keys?.length) {
      const allow = new Set(keys);
      items = items.filter((record) => allow.has(String(record['key'] ?? '')));
    }
    return items;
  });

  protected readonly orderedRecords = computed(() => {
    const config = this.orderedConfig();
    if (!config) {
      return [];
    }
    // Keep hidden rows so clerks can turn “Show on website” back on.
    let items = [...this.visibleRecords()];
    if (config.groupField) {
      const groupValue = this.formValues()[config.groupField];
      const group = typeof groupValue === 'string' ? groupValue.trim() : '';
      if (group) {
        items = items.filter((record) => String(record[config.groupField!] ?? '') === group);
      }
    }
    return items.sort((left, right) => {
      const leftHidden = left['active'] === false ? 1 : 0;
      const rightHidden = right['active'] === false ? 1 : 0;
      if (leftHidden !== rightHidden) {
        return leftHidden - rightHidden;
      }
      return Number(left[config.sortField] ?? 0) - Number(right[config.sortField] ?? 0);
    });
  });

  protected readonly orderedPreviewLines = computed(() => {
    const config = this.orderedConfig();
    if (!config) {
      return [];
    }
    // Public-order preview: active rows only (hidden rows remain editable in the order list).
    return this.orderedRecords()
      .filter((record) => record['active'] !== false)
      .map((record) => this.orderedPublicPreviewLabel(record))
      .filter(Boolean);
  });

  protected readonly orderedGroupFilterActive = computed(() => {
    const config = this.orderedConfig();
    if (!config?.groupField) {
      return true;
    }
    const groupValue = this.formValues()[config.groupField];
    return typeof groupValue === 'string' && groupValue.trim().length > 0;
  });

  protected readonly showOrderedPanel = computed(
    () => this.isOrderedEditor() && !this.recordsLoading() && !this.loadError(),
  );

  protected readonly showOrderedPanelAtTop = computed(
    () =>
      this.showOrderedPanel() &&
      (!this.isLeadershipTask() || Boolean(this.editorOptions()?.lockedGroupId)),
  );

  protected readonly isLeadershipTask = computed(() => this.taskId() === 'update-leadership');

  protected readonly selectedLeadershipGroupLabel = computed(() => {
    const groupValue = this.formValues()['groupId'];
    return typeof groupValue === 'string' ? leadershipGroupLabel(groupValue.trim()) : '';
  });

  protected readonly showLeadershipInsertPosition = computed(
    () => this.isLeadershipTask() && !this.editingId() && this.orderedGroupFilterActive(),
  );

  protected readonly leadershipInsertOptions = computed(() =>
    buildLeadershipInsertOptions(this.orderedRecords()),
  );

  protected readonly electedRosterMissingMayorWarning = computed(() => {
    if (!this.isLeadershipTask()) {
      return false;
    }
    const groupValue = this.formValues()['groupId'];
    if (groupValue !== 'mayor-council') {
      return false;
    }
    return electedRosterMissingMayorLine(this.records());
  });

  protected readonly formTitle = computed(() => {
    const override = this.editorOptions()?.titleOverride;
    if (override) {
      return override;
    }
    const active = this.task();
    if (!active) {
      return '';
    }
    if (this.isSingleton()) {
      return 'Edit the saved settings';
    }
    if (active.id === 'update-contacts') {
      return this.editingId() ? 'Edit this item' : 'Add a new item';
    }
    if (active.id === 'update-leadership') {
      return this.editingId() ? 'Edit this name on the website' : 'Add a new name to the list';
    }
    return this.editingId() ? 'Edit this saved entry' : 'Add a new entry';
  });

  protected readonly formLead = computed(() => {
    const override = this.editorOptions()?.leadOverride;
    if (override) {
      return override;
    }
    const active = this.task();
    if (!active) {
      return '';
    }
    if (this.isSingleton()) {
      return 'Changes save to the live website.';
    }
    if (active.id === 'update-contacts') {
      return this.editingId()
        ? 'You are editing an existing row. Update the text residents see.'
        : 'Prefer Edit on an existing Clerk or Superintendent row instead of adding a new one.';
    }
    if (active.id === 'update-leadership') {
      return this.editingId()
        ? 'Change the name line below, then Save. That updates the same row on /contact (for example replacing “To Be Announced” with a real name).'
        : 'Choose the list first. Prefer Edit on an existing row when updating a name. Use Add only when the person is not already listed.';
    }
    if (this.editingId()) {
      return 'You are editing an existing item. Save updates the live site.';
    }
    return 'Fill in the fields below to add a new item on the live site.';
  });

  protected readonly hideAddNew = computed(() => {
    if (this.editorOptions()?.hideAddNew !== true) {
      return false;
    }
    return this.visibleRecords().length > 0;
  });

  protected readonly showRecordPicker = computed(() => {
    if (!this.task() || this.isSingleton() || this.isOrderedEditor()) {
      return false;
    }
    if (this.editorOptions()?.autoEditRecordId && this.visibleRecords().length <= 1) {
      return false;
    }
    return this.visibleRecords().length > 0;
  });

  /**
   * URL the post-save "See on live website" button opens.
   * - When a record has just been saved, links straight to the per-record DOM id on the live site.
   * - When no save has happened yet, falls back to the section-level URL so the button still works.
   * - Returns `null` for tasks with `showPublicPreview: false`.
   */
  protected readonly liveSiteUrl = computed<string | null>(() => {
    const taskId = this.taskId();
    if (!taskId || TASKS_WITHOUT_LIVE_LINK.has(taskId)) {
      return null;
    }
    const options = this.editorOptions();
    const recordLink = buildClerkTaskLiveLink({
      taskId,
      savedId: this.lastSavedId(),
      formValues: this.lastSavedFormValues(),
    });
    if (options?.liveSiteUrl) {
      if (options.useRecordLiveLink === false || !this.lastSavedId()) {
        return options.liveSiteUrl;
      }
    }
    return recordLink;
  });

  protected readonly canDeleteRecord = computed(() => {
    const active = this.task();
    const id = this.editingId();
    if (!active || !id || this.isSingleton()) {
      return false;
    }
    return !this.isProtectedDeleteTarget(active.model, id);
  });

  protected readonly savePreviewLines = computed(() =>
    buildClerkSavePreviewLines(
      this.displayFields(),
      this.formValues(),
      this.baselineFormValues(),
      Boolean(this.editingId()),
    ),
  );

  protected readonly deleteBlockedReason = computed(() => {
    const active = this.task();
    const id = this.editingId();
    if (!active || !id) {
      return null;
    }
    if (this.isProtectedDeleteTarget(active.model, id)) {
      return 'This row is required by the Contact page and cannot be deleted. Update the text instead.';
    }
    return null;
  });

  constructor() {
    effect(() => {
      const id = this.taskId();
      const options = this.editorOptions();
      this.editingId.set(null);
      this.submitResult.set(null);
      this.clearSubmitFeedback();
      this.loadError.set(null);
      this.lastSavedId.set(null);
      this.lastSavedFormValues.set({});
      const fieldDefs = id ? clerkTaskFormFields(id) : [];
      this.commitFormValues(
        defaultDynamicFormValues(fieldDefs, {
          taskId: id ?? undefined,
          lockedGroupId: options?.lockedGroupId,
        }),
        true,
      );
      this.fileUploadingField.set(null);
      this.fileUploadError.set(null);
      if (id) {
        void this.loadRecords(id);
      } else {
        this.records.set([]);
      }
    });

    effect(() => {
      this.orderedList.set(this.orderedRecords());
    });
  }

  ngOnInit(): void {
    void this.staffAuth.refreshSession();
  }

  protected fieldInputId(fieldName: string): string {
    const task = this.taskId() ?? 'task';
    return `cms-field-${task}-${fieldName}`;
  }

  protected sectionTrack(section: ClerkFormSection): string {
    return clerkFormSectionTrack(section);
  }

  protected fieldPreviewHint(field: ClerkFormFieldDefinition): string | null {
    const id = this.taskId();
    return id ? resolveFieldPreviewHint(id, field, this.formValues()) : null;
  }

  protected fieldValue(field: ClerkFormFieldDefinition): string | boolean {
    const value = this.formValues()[field.name];
    if (field.type === 'checkbox') {
      return value === true;
    }
    return typeof value === 'string' ? value : '';
  }

  protected nativeDateInputType(field: ClerkFormFieldDefinition): 'date' | 'datetime-local' {
    return field.type === 'datetime' ? 'datetime-local' : 'date';
  }

  protected updateField(fieldName: string, value: string | boolean): void {
    if (this.guidanceFieldName() === fieldName) {
      this.submitGuidance.set(null);
      this.guidanceFieldName.set(null);
    }
    this.formValues.update((current) => {
      const next = { ...current, [fieldName]: value };
      return this.taskId() === 'post-notice' ? applyPostNoticeAttachmentDefaults(next) : next;
    });
  }

  protected fieldNeedsAttention(fieldName: string): boolean {
    return this.guidanceFieldName() === fieldName;
  }

  protected numberToFieldValue(value: number | null): string {
    return value == null ? '' : String(value);
  }

  protected selectOptions(field: ClerkFormFieldDefinition): { label: string; value: string }[] {
    return (field.options ?? []).map((option) => ({
      label: option.label,
      value: option.value,
    }));
  }

  protected uploadImagePreviewUrl(field: ClerkFormFieldDefinition): string | null {
    return clerkUploadImagePreviewUrl(field, this.fieldValue(field));
  }

  protected isHeroPhotoField(field: ClerkFormFieldDefinition): boolean {
    return field.name === 'heroImageUrl' && field.uploadValue === 'publicUrl';
  }

  protected async onFileOrUrlSelected(
    field: ClerkFormFieldDefinition,
    event: Event,
  ): Promise<void> {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file) {
      return;
    }

    this.fileUploadError.set(null);
    await this.staffAuth.refreshSession();
    if (!this.staffAuth.isStaff()) {
      this.fileUploadError.set(
        'Next step: sign in at /admin/login, then choose the file again to upload.',
      );
      inputEl.value = '';
      return;
    }

    const sectionId = field.uploadSectionId?.trim();
    if (!sectionId) {
      this.fileUploadError.set(
        'Next step: call Town Hall / IT — this upload box is missing its folder setting.',
      );
      inputEl.value = '';
      return;
    }
    this.fileUploadingField.set(field.name);
    try {
      const uploaded = await this.documentUploads.uploadDocument(file, sectionId);
      this.updateField(field.name, resolveClerkUploadFieldValue(field, uploaded));
      if (field.uploadValue === 'publicUrl') {
        this.messages.add({
          severity: 'success',
          summary: 'Photo uploaded',
          detail:
            'A durable townofwiley.gov photo address is filled in below. Click Save to publish. Public site updates within about one minute.',
          life: 12_000,
        });
      }
    } catch (error: unknown) {
      const detail =
        error instanceof Error && error.message.trim()
          ? `Next step: ${error.message.trim()}`
          : field.uploadValue === 'publicUrl'
            ? 'Next step: sign in again, then choose the photo once more (do not paste temporary S3 links).'
            : 'Next step: try the upload again, or paste the storage file code manually.';
      this.fileUploadError.set(detail);
    } finally {
      this.fileUploadingField.set(null);
      inputEl.value = '';
      this.cdr.markForCheck();
    }
  }

  protected startNewRecord(): void {
    if (this.isFormDirty() && !window.confirm('Discard unsaved changes and start a new entry?')) {
      return;
    }

    const preservedGroupId =
      this.isLeadershipTask() && typeof this.formValues()['groupId'] === 'string'
        ? this.formValues()['groupId']
        : undefined;

    this.editingId.set(null);
    this.submitResult.set(null);
    this.clearSubmitFeedback();
    this.lastSavedId.set(null);
    this.lastSavedFormValues.set({});
    this.commitFormValues(
      defaultDynamicFormValues(this.fields(), {
        taskId: this.taskId() ?? undefined,
        lockedGroupId: this.editorOptions()?.lockedGroupId,
      }),
      true,
    );

    if (typeof preservedGroupId === 'string' && preservedGroupId.trim()) {
      this.updateField('groupId', preservedGroupId);
    }

    this.leadershipInsertPosition.set(LEADERSHIP_INSERT_BOTTOM);
    this.fileUploadError.set(null);
  }

  protected editRecord(record: Record<string, unknown>): void {
    const id = record['id'];
    if (typeof id !== 'string') {
      return;
    }
    if (
      this.isFormDirty() &&
      this.editingId() !== id &&
      !window.confirm('Discard unsaved changes and open this item?')
    ) {
      return;
    }
    this.editingId.set(id);
    this.submitResult.set(null);
    this.clearSubmitFeedback();
    this.lastSavedId.set(null);
    this.lastSavedFormValues.set({});
    const values = recordToFormValues(this.fields(), record);
    // Stale temporary S3 hero links look “filled in” but never render on the public site.
    const hero = values['heroImageUrl'];
    if (typeof hero === 'string' && isEphemeralCmsAssetUrl(hero)) {
      values['heroImageUrl'] = '';
      this.fileUploadError.set(
        'Next step: choose the homepage photo again from this computer, then click Save. The previous link was temporary and cannot be used.',
      );
    }
    this.commitFormValues(values, true);
  }

  protected recordLabel(record: Record<string, unknown>): string {
    const custom = this.editorOptions()?.recordLabel;
    if (custom) {
      return custom(record);
    }
    const active = this.task();
    if (!active) {
      return 'Record';
    }
    return cmsRecordSummaryLabel(active.model, record);
  }

  protected orderedItemLabel(record: Record<string, unknown>): string {
    return this.recordVisibilityLabel(record, this.orderedPublicPreviewLabel(record));
  }

  /** Label for the public-order preview (no Hidden/Draft suffix). */
  protected orderedPublicPreviewLabel(record: Record<string, unknown>): string {
    const config = this.orderedConfig();
    if (!config) {
      return this.recordLabel(record);
    }
    const preview = String(record[config.previewField] ?? '').trim();
    const prefixRaw = config.prefixField ? String(record[config.prefixField] ?? '').trim() : '';
    const prefix = prefixRaw ? (siteCopyPlainLabel(prefixRaw) ?? prefixRaw) : '';
    if (prefix && preview) {
      return `${prefix}: ${preview}`;
    }
    return preview || prefix || this.recordLabel(record);
  }

  protected editActionLabel(record: Record<string, unknown>): string {
    return `Edit ${this.orderedItemLabel(record)}`;
  }

  protected pickerRecordLabel(record: Record<string, unknown>): string {
    return this.recordVisibilityLabel(record, this.recordLabel(record));
  }

  protected pickerEditActionLabel(record: Record<string, unknown>): string {
    return `Edit ${this.pickerRecordLabel(record)}`;
  }

  protected updateLeadershipInsertPosition(value: string): void {
    this.leadershipInsertPosition.set(value);
  }

  private async persistOrderedList(
    reordered: Record<string, unknown>[],
    successLabel = 'List order',
  ): Promise<void> {
    const active = this.task();
    const config = this.orderedConfig();
    if (!active || !config || reordered.length === 0) {
      return;
    }

    const previous = new Map(
      this.orderedRecords().map((record) => [
        String(record['id'] ?? ''),
        Number(record[config.sortField] ?? 0),
      ]),
    );
    const updates = reordered
      .map((record, index) => ({
        id: String(record['id'] ?? ''),
        displayOrder: index,
      }))
      .filter(
        (update) =>
          update.id && previous.has(update.id) && previous.get(update.id) !== update.displayOrder,
      );

    if (updates.length === 0) {
      this.orderedList.set(reordered);
      return;
    }

    this.reordering.set(true);
    this.clearSubmitFeedback();
    try {
      await this.genericModel.reorderRecords(active.model, updates);
      this.orderedList.set(reordered);
      await this.cmsStore.forceLiveRefresh();
      await this.loadRecords(active.id);
      this.showSavedToast(successLabel);
    } catch (err: unknown) {
      this.orderedList.set(this.orderedRecords());
      const msg = err instanceof Error ? err.message : '';
      this.submitGuidance.set(
        msg ||
          'Next step: try moving the item again. If it still does not stick, sign in at /admin/login and retry.',
      );
      throw err;
    } finally {
      this.reordering.set(false);
    }
  }

  private async applyLeadershipInsertOrder(savedId: string, insertIndex: number): Promise<void> {
    const existing = this.orderedRecords().filter(
      (record) => String(record['id'] ?? '') !== savedId,
    );
    const newRecord = this.records().find((record) => String(record['id'] ?? '') === savedId);
    if (!newRecord || newRecord['active'] === false) {
      return;
    }

    const groupField = this.orderedConfig()?.groupField;
    const groupValue = this.formValues()[groupField ?? 'groupId'];
    const group = typeof groupValue === 'string' ? groupValue.trim() : '';
    if (group && String(newRecord[groupField ?? 'groupId'] ?? '') !== group) {
      return;
    }

    const reordered = [...existing];
    reordered.splice(Math.min(insertIndex, reordered.length), 0, newRecord);
    await this.persistOrderedList(reordered);
  }

  protected async onOrderedListReorder(event: unknown): Promise<void> {
    // PrimeNG OrderList mutates the bound array in place, then emits `onReorder` with
    // `selection` (not the full list) unless dragdrop passes a single dragged item.
    const reordered = resolveOrderListAfterReorder(event, this.orderedList());
    if (reordered.length === 0) {
      return;
    }

    await this.staffAuth.refreshSession();
    if (!this.staffAuth.isStaff()) {
      this.showSaveGuidance(
        'Next step: sign in at /admin/login, then drag the list again to save the new order.',
      );
      return;
    }

    try {
      await this.persistOrderedList(reordered);
    } catch {
      // persistOrderedList already sets submitGuidance
    }
  }

  protected async submitForm(): Promise<void> {
    const active = this.task();
    if (!active) {
      return;
    }

    await this.staffAuth.refreshSession();
    if (!this.staffAuth.isStaff()) {
      this.showSaveGuidance(
        'Next step: sign in at /admin/login, then return here and click Save to website.',
      );
      return;
    }

    if (!confirmClerkSensitiveSave(active.id, this.formValues())) {
      return;
    }

    this.submitting.set(true);
    this.submitResult.set(null);
    this.clearSubmitFeedback();

    try {
      const rawInput = formValuesToMutationInput(
        this.fields(),
        this.formValues(),
        this.editingId(),
      );
      const input =
        active.id === 'update-leadership'
          ? prepareLeadershipRosterMutationInput(rawInput, this.editingId())
          : rawInput;
      const insertIndex =
        active.id === 'update-leadership' && !this.editingId()
          ? resolveLeadershipInsertIndex(this.leadershipInsertPosition(), this.orderedRecords())
          : null;
      let savedId: string;

      if (active.model === 'SiteSettings') {
        savedId = await this.siteSettings.saveSiteSettings(input as unknown as SiteSettingsInput);
      } else if (this.editingId()) {
        savedId = await this.genericModel.updateModel(active.model, input);
      } else {
        savedId = await this.genericModel.createModel(active.model, input);
      }

      const partialSaveWarning =
        active.model === 'SiteSettings'
          ? this.siteSettings.consumeLastMutationWarning()
          : this.genericModel.consumeLastMutationWarning();
      if (partialSaveWarning) {
        this.messages.add({
          severity: 'warn',
          summary: 'Saved with skipped fields',
          detail: partialSaveWarning,
          life: 16_000,
        });
      }

      const savedFormSnapshot = { ...this.formValues() };
      const visibility = describeClerkSaveVisibility(savedFormSnapshot);
      const savedLabel = this.recordLabel({ id: savedId, ...savedFormSnapshot });
      this.showSavedToast(savedLabel, visibility);
      this.messages.add({
        severity: 'info',
        summary: 'Saved',
        detail: `${visibility} Residents may need a normal refresh; wait about a minute for the public copy.`,
        life: 12_000,
      });

      // Clear dirty state before reload so editRecord() does not prompt to discard,
      // and so applyLoadedRecordSelection can select the same id without a confirm.
      this.editingId.set(savedId);
      this.commitFormValues(savedFormSnapshot, true);

      await this.cmsStore.forceLiveRefresh();
      await this.loadRecords(active.id);

      if (active.id === 'update-leadership' && insertIndex != null) {
        await this.applyLeadershipInsertOrder(savedId, insertIndex);
      }

      // Stay on the saved record so clerks do not re-create a duplicate published entry.
      const savedRecord = this.records().find((record) => String(record['id'] ?? '') === savedId);
      if (savedRecord) {
        this.editingId.set(savedId);
        this.commitFormValues(recordToFormValues(this.fields(), savedRecord), true);
      } else if (!this.isSingleton()) {
        this.editingId.set(savedId);
        this.commitFormValues(savedFormSnapshot, true);
      }

      // Set after loadRecords/editRecord — those paths clear submitResult.
      const liveLink = buildClerkTaskLiveLink({
        taskId: active.id,
        savedId,
        formValues: savedFormSnapshot,
      });
      const verifySuffix = liveLink
        ? `Use the button below to check: ${liveLink}`
        : 'Use the button below to check the public page.';
      this.submitResult.set(`Saved. ${visibility} ${verifySuffix}`);
      this.lastSavedId.set(savedId);
      this.lastSavedFormValues.set(savedFormSnapshot);
    } catch (err: unknown) {
      if (err instanceof ClerkFormGuidanceError) {
        this.showSaveGuidance(err.message, err.fieldName);
        return;
      }
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String((err as { message?: unknown }).message)
            : '';
      this.showSaveGuidance(
        msg
          ? `Next step: ${msg} If that does not help, sign in at /admin/login and try Save again.`
          : 'Next step: sign in at /admin/login, then click Save to website again.',
      );
    } finally {
      this.submitting.set(false);
    }
  }

  protected async deleteCurrentRecord(): Promise<void> {
    const active = this.task();
    const id = this.editingId();
    if (!active || !id || active.model === 'SiteSettings') {
      return;
    }

    if (this.isProtectedDeleteTarget(active.model, id)) {
      this.showSaveGuidance(
        this.deleteBlockedReason() ??
          'Next step: edit the text on this row and Save instead of deleting it.',
      );
      return;
    }

    await this.staffAuth.refreshSession();
    if (!this.staffAuth.isStaff()) {
      this.showSaveGuidance(
        'Next step: sign in at /admin/login before deleting content.',
      );
      return;
    }

    const label = this.recordLabel({ id, ...this.formValues() });
    const hideCheckbox = this.fields().find((field) => field.type === 'checkbox');
    const hideHint = hideCheckbox
      ? ` To hide it without deleting, turn off the "${hideCheckbox.label}" box and save instead.`
      : '';
    const confirmed = window.confirm(
      `Permanently delete this item?\n\n${label}\n\nThis cannot be undone.${hideHint}`,
    );
    if (!confirmed) {
      return;
    }

    this.deleting.set(true);
    this.submitResult.set(null);
    this.clearSubmitFeedback();

    try {
      const deletedId = await this.genericModel.deleteRecord(active.model, id);
      void deletedId;
      this.submitResult.set(`Deleted. Hard-refresh ${active.previewPath} to verify.`);
      this.showSavedToast(this.recordLabel({ id, ...this.formValues() }));
      await this.cmsStore.forceLiveRefresh();
      await this.loadRecords(active.id);
      this.startNewRecord();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      this.showSaveGuidance(
        msg ||
          'Next step: sign in at /admin/login, then try Delete again. Or turn off Show on website and Save to hide the item instead.',
      );
    } finally {
      this.deleting.set(false);
    }
  }

  private clearSubmitFeedback(): void {
    this.submitGuidance.set(null);
    this.guidanceFieldName.set(null);
  }

  private showSaveGuidance(message: string, fieldName?: string | null): void {
    this.submitGuidance.set(message);
    this.guidanceFieldName.set(fieldName ?? null);
    if (fieldName) {
      queueMicrotask(() => this.focusGuidedField(fieldName));
    }
  }

  private focusGuidedField(fieldName: string): void {
    if (typeof document === 'undefined') {
      return;
    }
    const id = this.fieldInputId(fieldName);
    const root = document.getElementById(id);
    if (!root) {
      return;
    }
    root.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const focusable = root.matches('input, textarea, select, [contenteditable="true"]')
      ? root
      : root.querySelector<HTMLElement>('input, textarea, select, [contenteditable="true"]');
    focusable?.focus();
  }

  private isProtectedDeleteTarget(model: string, id: string): boolean {
    if (model !== 'OfficialContact') {
      return false;
    }
    return id === OFFICIAL_CONTACT_ID_TOWN_INFORMATION || id === OFFICIAL_CONTACT_ID_CITY_CLERK;
  }

  private commitFormValues(values: Record<string, string | boolean>, resetBaseline: boolean): void {
    this.formValues.set(values);
    if (resetBaseline) {
      this.baselineFormValues.set({ ...values });
    }
  }

  private async loadRecords(taskId: ClerkCmsTaskId): Promise<void> {
    const active = clerkTaskById(taskId);
    if (!active) {
      return;
    }

    this.recordsLoading.set(true);
    this.loadError.set(null);
    try {
      const items =
        active.model === 'SiteSettings'
          ? await this.siteSettings.listSiteSettings(1)
          : await this.genericModel.listRecords(active.model, 50);
      this.records.set(items);

      if (CMS_SINGLETON_MODELS.has(active.model) && items[0]) {
        this.editRecord(items[0]);
      } else {
        this.applyLoadedRecordSelection(items);
      }
    } catch (err: unknown) {
      this.records.set([]);
      const msg = err instanceof Error ? err.message : '';
      this.loadError.set(
        msg || 'Could not load saved items. Sign in at /admin/login and try again.',
      );
    } finally {
      this.recordsLoading.set(false);
    }
  }

  private applyLoadedRecordSelection(items: Record<string, unknown>[]): void {
    const options = this.editorOptions();
    if (!options) {
      return;
    }
    let visible = items;
    if (options.recordMatch) {
      visible = visible.filter((record) => options.recordMatch!(record));
    }
    if (options.allowedSiteCopyKeys?.length) {
      const allow = new Set(options.allowedSiteCopyKeys);
      visible = visible.filter((record) => allow.has(String(record['key'] ?? '')));
    }
    const autoId = options.autoEditRecordId;
    if (autoId) {
      const found = visible.find((record) => String(record['id'] ?? '') === autoId) ?? visible[0];
      if (found) {
        this.editRecord(found);
      }
      return;
    }
    if (options.hideAddNew && visible.length === 1 && visible[0]) {
      this.editRecord(visible[0]);
    }
  }

  private showSavedToast(itemLabel: string, visibility = 'Saved to the website database.'): void {
    this.messages.add({
      severity: 'success',
      summary: `✅ ${itemLabel} saved`,
      detail: visibility,
      life: 5_000,
    });
  }

  private recordVisibilityLabel(record: Record<string, unknown>, base: string): string {
    const status =
      typeof record['publishStatus'] === 'string'
        ? record['publishStatus'].trim().toLowerCase()
        : '';
    if (status === 'draft') {
      return `${base} (Draft)`;
    }
    if (record['active'] === false) {
      return `${base} (Hidden)`;
    }
    return base;
  }

  private isFormDirty(): boolean {
    return JSON.stringify(this.formValues()) !== JSON.stringify(this.baselineFormValues());
  }

  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.isFormDirty()) {
      return;
    }
    event.preventDefault();
    event.returnValue = '';
  }

  /**
   * Href for the post-save verify control. Must stay a real `<a target="_blank">` (not
   * `window.open` after `await`) so popup blockers do not swallow the click.
   */
  protected readonly verifyLiveSiteHref = computed(() => {
    const active = this.task();
    if (!active?.previewPath) {
      return null;
    }
    return this.liveSiteUrl() ?? `https://townofwiley.gov${active.previewPath}`;
  });

  /** Best-effort public cache refresh; must not delay navigation of the verify link. */
  protected primeLiveSiteCache(): void {
    void this.cmsStore.forceLiveRefresh();
  }
}
