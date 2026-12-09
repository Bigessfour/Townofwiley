import { inject, Injectable } from '@angular/core';
import { generateClient, type GraphQLResult } from 'aws-amplify/api';
import { StaffAuthService } from './auth/staff-auth.service';
import {
  CMS_MODEL_LIST_FIELDS,
  cmsCreateInputType,
  cmsCreateMutationField,
  cmsDeleteInputType,
  cmsDeleteMutationField,
  cmsListQueryField,
  cmsUpdateInputType,
  cmsUpdateMutationField,
} from './cms-admin/cms-model-admin-fields';
import {
  assertCmsAdminModel,
  type CmsAdminModel,
  type CmsAdminOperation,
  extractGraphqlFailureMessage,
  requireAuthenticatedAdmin,
  toClerkFriendlyGraphqlError,
} from './cms-admin/cms-staff-appsync-auth';
import { sanitizeNoticeHtml } from './cms-notice-html';
import { LoggingService } from './logging.service';

function safeSerializeAdminError(error: unknown): string {
  try {
    if (error instanceof Error) {
      return JSON.stringify({
        name: error.name,
        message: error.message,
        cause: error.cause instanceof Error ? error.cause.message : error.cause,
      });
    }
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

/** Fields that may be missing until TowCms Amplify GraphQL schema is redeployed. */
const SCHEMA_OPTIONAL_LIST_FIELDS: Partial<Record<string, readonly string[]>> = {
  Announcement: ['publishStatus', 'publishAt'],
  SiteSettings: ['metaDescription'],
};

/** True when AppSync rejects a selection/input field that is not on the live schema yet. */
function isUnknownGraphqlFieldError(message: string): boolean {
  // Live mutations return GraphQL validation like:
  // `Validation error of type FieldUndefined: Field 'publishStatus' in type 'CreateAnnouncementInput' is undefined`
  // Selection-set wording (`Cannot query field`) still appears on list/read failures.
  return /FieldUndefined|unknown field|cannot query field|field undefined/i.test(message);
}

/** True when the list root (model) itself is missing — not a nested optional field. */
function isMissingModelListError(model: string, message: string): boolean {
  const listField = cmsListQueryField(model);
  const escaped = listField.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return (
    new RegExp(`cannot query field ['"]?${escaped}['"]?`, 'i').test(message) ||
    /Unknown type|type .* not found in schema/i.test(message)
  );
}

@Injectable({
  providedIn: 'root',
})
export class CmsGenericModelAdminService {
  private readonly staffAuth = inject(StaffAuthService);
  private readonly logging = inject(LoggingService);

  /** Clerk-facing note after a save that dropped undeployed optional fields. Cleared on read. */
  private lastMutationWarning: string | null = null;

  consumeLastMutationWarning(): string | null {
    const warning = this.lastMutationWarning;
    this.lastMutationWarning = null;
    return warning;
  }

  async isAuthenticatedAdmin(): Promise<boolean> {
    await this.staffAuth.refreshSession();
    return this.staffAuth.isStaff();
  }

  async listRecords(model: string, limit = 50): Promise<Record<string, unknown>[]> {
    assertCmsAdminModel(model);
    const fields = CMS_MODEL_LIST_FIELDS[model];
    if (!fields?.length) {
      return [];
    }

    await requireAuthenticatedAdmin(this.staffAuth);
    if (this.staffAuth.playwrightStaffBypassActive()) {
      return [];
    }

    const listField = cmsListQueryField(model);

    const runList = async (selectionFields: readonly string[]) => {
      const selection = selectionFields.join('\n');
      const query = /* GraphQL */ `
      query List${model}Records($limit: Int) {
        ${listField}(limit: $limit) {
          items {
            ${selection}
          }
        }
      }
    `;
      const response = await this.executeStaffGraphql<
        Record<string, { items?: Record<string, unknown>[] }>
      >('list', model, query, { limit });

      return (response.data?.[listField]?.items ?? []).filter(
        (item): item is Record<string, unknown> => item != null && typeof item === 'object',
      );
    };

    try {
      return await runList(fields);
    } catch (error: unknown) {
      const message = extractGraphqlFailureMessage(error);
      const optional = SCHEMA_OPTIONAL_LIST_FIELDS[model] ?? [];
      if (optional.length && isUnknownGraphqlFieldError(message)) {
        try {
          const trimmed = fields.filter((field) => !optional.includes(field));
          return await runList(trimmed);
        } catch (retryError: unknown) {
          this.logAdminFailure('list', model, retryError);
          throw new Error(toClerkFriendlyGraphqlError(retryError, 'list', model), {
            cause: retryError,
          });
        }
      }
      // Newer models (e.g. HomepageTask) may not exist on AppSync until TowCms is redeployed.
      if (isMissingModelListError(model, message)) {
        this.logAdminFailure('list', model, error);
        return [];
      }
      this.logAdminFailure('list', model, error);
      throw new Error(toClerkFriendlyGraphqlError(error, 'list', model), { cause: error });
    }
  }

  async createModel(model: string, input: Record<string, unknown>): Promise<string> {
    return this.createRecord(model, input);
  }

  async createRecord(model: string, input: Record<string, unknown>): Promise<string> {
    assertCmsAdminModel(model);
    this.lastMutationWarning = null;
    let sanitized = this.sanitizeMutationInput(model, input, 'create');
    const createField = cmsCreateMutationField(model);
    const inputType = cmsCreateInputType(model);
    const query = /* GraphQL */ `
      mutation Create${model}Record($input: ${inputType}!) {
        ${createField}(input: $input) {
          id
        }
      }
    `;

    try {
      const response = await this.executeStaffGraphql<Record<string, { id?: string }>>(
        'create',
        model,
        query,
        { input: sanitized },
      );

      const id = response.data?.[createField]?.id;
      if (!id) {
        throw new Error(`${model} record was not created.`);
      }

      this.logAdminSuccess('create', model, id);
      return id;
    } catch (error: unknown) {
      const message = extractGraphqlFailureMessage(error);
      const optional = SCHEMA_OPTIONAL_LIST_FIELDS[model] ?? [];
      if (optional.length && isUnknownGraphqlFieldError(message)) {
        const omitted = optional.filter((field) => field in sanitized);
        this.rejectUnsafeOptionalFieldOmit(model, sanitized, omitted);
        try {
          sanitized = this.stripOptionalSchemaFields(sanitized, optional);
          const response = await this.executeStaffGraphql<Record<string, { id?: string }>>(
            'create',
            model,
            query,
            { input: sanitized },
          );
          const id = response.data?.[createField]?.id;
          if (!id) {
            throw new Error(`${model} record was not created.`, { cause: error });
          }
          this.recordOmittedFieldsWarning(model, omitted);
          this.logAdminSuccess('create', model, id);
          return id;
        } catch (retryError: unknown) {
          this.logAdminFailure('create', model, retryError);
          throw new Error(toClerkFriendlyGraphqlError(retryError, 'create', model), {
            cause: retryError,
          });
        }
      }
      this.logAdminFailure('create', model, error);
      throw new Error(toClerkFriendlyGraphqlError(error, 'create', model), { cause: error });
    }
  }

  async updateModel(model: string, input: Record<string, unknown>): Promise<string> {
    return this.updateRecord(model, input);
  }

  async updateRecord(model: string, input: Record<string, unknown>): Promise<string> {
    assertCmsAdminModel(model);
    this.lastMutationWarning = null;
    let sanitized = this.sanitizeMutationInput(model, input, 'update');
    const id = sanitized['id'];
    if (typeof id !== 'string' || !id.trim()) {
      throw new Error('Record id is required to update.');
    }

    const updateField = cmsUpdateMutationField(model);
    const inputType = cmsUpdateInputType(model);
    const query = /* GraphQL */ `
      mutation Update${model}Record($input: ${inputType}!) {
        ${updateField}(input: $input) {
          id
        }
      }
    `;

    try {
      const response = await this.executeStaffGraphql<Record<string, { id?: string }>>(
        'update',
        model,
        query,
        { input: sanitized },
      );

      const updatedId = response.data?.[updateField]?.id;
      if (!updatedId) {
        throw new Error(`${model} record was not updated.`);
      }

      this.logAdminSuccess('update', model, updatedId);
      return updatedId;
    } catch (error: unknown) {
      const message = extractGraphqlFailureMessage(error);
      const optional = SCHEMA_OPTIONAL_LIST_FIELDS[model] ?? [];
      if (optional.length && isUnknownGraphqlFieldError(message)) {
        const omitted = optional.filter((field) => field in sanitized);
        this.rejectUnsafeOptionalFieldOmit(model, sanitized, omitted);
        try {
          sanitized = this.stripOptionalSchemaFields(sanitized, optional);
          const response = await this.executeStaffGraphql<Record<string, { id?: string }>>(
            'update',
            model,
            query,
            { input: sanitized },
          );
          const updatedId = response.data?.[updateField]?.id;
          if (!updatedId) {
            throw new Error(`${model} record was not updated.`, { cause: error });
          }
          this.recordOmittedFieldsWarning(model, omitted);
          this.logAdminSuccess('update', model, updatedId);
          return updatedId;
        } catch (retryError: unknown) {
          this.logAdminFailure('update', model, retryError);
          throw new Error(toClerkFriendlyGraphqlError(retryError, 'update', model), {
            cause: retryError,
          });
        }
      }
      this.logAdminFailure('update', model, error);
      throw new Error(toClerkFriendlyGraphqlError(error, 'update', model), { cause: error });
    }
  }

  async deleteModel(model: string, id: string): Promise<string> {
    return this.deleteRecord(model, id);
  }

  /** Persist new displayOrder values immediately (one update mutation per changed row). */
  async reorderRecords(
    model: string,
    updates: readonly { id: string; displayOrder: number }[],
  ): Promise<string[]> {
    const savedIds: string[] = [];
    for (const { id, displayOrder } of updates) {
      savedIds.push(await this.updateRecord(model, { id, displayOrder }));
    }
    return savedIds;
  }

  async deleteRecord(model: string, id: string): Promise<string> {
    assertCmsAdminModel(model);
    const trimmedId = id.trim();
    if (!trimmedId) {
      throw new Error('Record id is required to delete.');
    }

    const deleteField = cmsDeleteMutationField(model);
    const inputType = cmsDeleteInputType(model);
    const query = /* GraphQL */ `
      mutation Delete${model}Record($input: ${inputType}!) {
        ${deleteField}(input: $input) {
          id
        }
      }
    `;

    try {
      const response = await this.executeStaffGraphql<Record<string, { id?: string }>>(
        'delete',
        model,
        query,
        { input: { id: trimmedId } },
      );

      const deletedId = response.data?.[deleteField]?.id;
      if (!deletedId) {
        throw new Error(`${model} record was not deleted.`);
      }

      this.logAdminSuccess('delete', model, deletedId);
      return deletedId;
    } catch (error: unknown) {
      this.logAdminFailure('delete', model, error);
      throw new Error(toClerkFriendlyGraphqlError(error, 'delete', model), { cause: error });
    }
  }

  private recordOmittedFieldsWarning(model: string, omitted: readonly string[]): void {
    if (!omitted.length) {
      return;
    }
    this.lastMutationWarning =
      `Saved, but these fields are not on the live CMS API yet and were skipped: ${omitted.join(', ')}. ` +
      `Ask IT to redeploy the TowCms stack so ${model} supports them.`;
  }

  /**
   * Never silently drop draft/schedule controls — a stripped save would publish by default
   * on the public snapshot path.
   */
  private rejectUnsafeOptionalFieldOmit(
    model: string,
    input: Record<string, unknown>,
    omitted: readonly string[],
  ): void {
    if (model !== 'Announcement') {
      return;
    }
    const droppingPublishControls = omitted.some(
      (field) => field === 'publishStatus' || field === 'publishAt',
    );
    if (!droppingPublishControls) {
      return;
    }
    const status =
      typeof input['publishStatus'] === 'string' ? input['publishStatus'].trim().toLowerCase() : '';
    const publishAt = typeof input['publishAt'] === 'string' ? input['publishAt'].trim() : '';
    if (status === 'draft' || publishAt) {
      throw new Error(
        'Could not save draft or schedule settings on the live CMS API. The notice was NOT published. Ask IT to redeploy the TowCms stack, then try again.',
      );
    }
    // Published-now saves may retry without undeployed fields; still warn via recordOmittedFieldsWarning.
  }

  private async executeStaffGraphql<TData>(
    operation: CmsAdminOperation,
    model: CmsAdminModel,
    query: string,
    variables: Record<string, unknown>,
  ): Promise<GraphQLResult<TData>> {
    await requireAuthenticatedAdmin(this.staffAuth);

    const response = (await generateClient().graphql({
      query,
      variables,
      authMode: 'userPool',
    } as never)) as GraphQLResult<TData>;

    if (!response || typeof response !== 'object') {
      throw new Error('Empty GraphQL response from AppSync.');
    }

    if (response.errors?.length) {
      throw new Error(
        response.errors
          .map((error: { message?: string | null }) => error.message?.trim())
          .filter((message: string | undefined): message is string => Boolean(message))
          .join(' '),
      );
    }

    return response;
  }

  private sanitizeMutationInput(
    model: CmsAdminModel,
    input: Record<string, unknown>,
    mode: 'create' | 'update',
  ): Record<string, unknown> {
    const allowed = new Set(CMS_MODEL_LIST_FIELDS[model]);
    const sanitized: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(input)) {
      if (key === 'id') {
        if (mode === 'update' && typeof value === 'string' && value.trim()) {
          sanitized['id'] = value.trim();
        }
        continue;
      }

      if (!allowed.has(key)) {
        continue;
      }

      if (value === null || value === undefined) {
        continue;
      }

      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) {
          continue;
        }
        sanitized[key] =
          model === 'Announcement' && key === 'detail' ? sanitizeNoticeHtml(trimmed) : trimmed;
        continue;
      }

      sanitized[key] = value;
    }

    return sanitized;
  }

  private stripOptionalSchemaFields(
    input: Record<string, unknown>,
    optional: readonly string[],
  ): Record<string, unknown> {
    const next = { ...input };
    for (const field of optional) {
      delete next[field];
    }
    return next;
  }

  private logAdminSuccess(operation: CmsAdminOperation, model: string, recordId: string): void {
    this.logging.log('info', `CMS admin ${operation} succeeded`, {
      eventType: `cms_admin_${operation}_success`,
      model,
      recordId,
    });
  }

  private logAdminFailure(operation: CmsAdminOperation, model: string, error: unknown): void {
    const extracted = extractGraphqlFailureMessage(error);
    this.logging.log('warn', `CMS admin ${operation} failed`, {
      eventType: `cms_admin_${operation}_failed`,
      model,
      error: extracted || (error instanceof Error ? error.message : String(error)),
      errorDetail: safeSerializeAdminError(error),
    });
  }
}
