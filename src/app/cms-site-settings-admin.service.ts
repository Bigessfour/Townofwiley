import { inject, Injectable } from '@angular/core';
import { generateClient, type GraphQLResult } from 'aws-amplify/api';
import { StaffAuthService } from './auth/staff-auth.service';
import { CMS_MODEL_LIST_FIELDS } from './cms-admin/cms-model-admin-fields';
import { requireAuthenticatedAdmin } from './cms-admin/cms-staff-appsync-auth';

type SiteSettingsRecord = Record<string, unknown> & {
  id: string;
  townName: string;
};

interface CreateSiteSettingsResult {
  createSiteSettings?: SiteSettingsRecord | null;
}

interface UpdateSiteSettingsResult {
  updateSiteSettings?: SiteSettingsRecord | null;
}

interface ListSiteSettingsResult {
  listSiteSettings?: {
    items?: SiteSettingsRecord[];
  } | null;
}

const SITE_SETTINGS_OPTIONAL_FIELDS = new Set(['metaDescription']);

function siteSettingsFieldSelection(includeOptional: boolean): string {
  return CMS_MODEL_LIST_FIELDS['SiteSettings']
    .filter((field) => includeOptional || !SITE_SETTINGS_OPTIONAL_FIELDS.has(field))
    .join('\n');
}

function listSiteSettingsQuery(includeOptional: boolean): string {
  return /* GraphQL */ `
  query ListSiteSettingsForAdmin($limit: Int) {
    listSiteSettings(limit: $limit) {
      items {
        ${siteSettingsFieldSelection(includeOptional)}
      }
    }
  }
`;
}

const CREATE_SITE_SETTINGS_MUTATION = /* GraphQL */ `
  mutation CreateSiteSettings($input: CreateSiteSettingsInput!) {
    createSiteSettings(input: $input) {
      id
      townName
    }
  }
`;

const UPDATE_SITE_SETTINGS_MUTATION = /* GraphQL */ `
  mutation UpdateSiteSettings($input: UpdateSiteSettingsInput!) {
    updateSiteSettings(input: $input) {
      id
      townName
    }
  }
`;

const client = generateClient();

export interface SiteSettingsInput {
  id?: string;
  townName: string;
  officeHours?: string;
  address?: string;
  phone?: string;
  email?: string;
  pageTitle?: string;
  metaDescription?: string;
  heroEyebrow?: string;
  heroStatus?: string;
  heroTitle?: string;
  heroMessage?: string;
  heroSubtext?: string;
  heroImageUrl?: string;
  welcomeLabel?: string;
  welcomeHeading?: string;
  welcomeBody?: string;
  welcomeCaption?: string;
}

@Injectable({
  providedIn: 'root',
})
export class CmsSiteSettingsAdminService {
  private readonly staffAuth = inject(StaffAuthService);

  /** Clerk-facing note when metaDescription was skipped on save. Cleared on read. */
  private lastMutationWarning: string | null = null;

  consumeLastMutationWarning(): string | null {
    const warning = this.lastMutationWarning;
    this.lastMutationWarning = null;
    return warning;
  }

  async listSiteSettings(limit = 1): Promise<Record<string, unknown>[]> {
    await requireAuthenticatedAdmin(this.staffAuth);
    const run = async (includeOptional: boolean) => {
      const response = (await client.graphql({
        query: listSiteSettingsQuery(includeOptional),
        variables: { limit },
        authMode: 'userPool',
      })) as GraphQLResult<ListSiteSettingsResult>;

      if (response.errors?.length) {
        throw new Error(
          response.errors
            .map((error: { message?: string | null }) => error.message?.trim())
            .filter((message: string | undefined): message is string => Boolean(message))
            .join(' '),
        );
      }

      return (response.data?.listSiteSettings?.items ?? []).filter(
        (item): item is SiteSettingsRecord =>
          item != null && typeof item === 'object' && typeof item.id === 'string',
      );
    };

    try {
      return await run(true);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      if (/unknown field|cannot query field|metaDescription/i.test(message)) {
        return await run(false);
      }
      throw error;
    }
  }

  async createSiteSettings(input: SiteSettingsInput): Promise<string> {
    await requireAuthenticatedAdmin(this.staffAuth);
    return this.mutateSiteSettings('create', input);
  }

  async updateSiteSettings(input: SiteSettingsInput & { id: string }): Promise<string> {
    await requireAuthenticatedAdmin(this.staffAuth);
    return this.mutateSiteSettings('update', input);
  }

  private async mutateSiteSettings(
    mode: 'create' | 'update',
    input: SiteSettingsInput,
  ): Promise<string> {
    this.lastMutationWarning = null;
    const query = mode === 'create' ? CREATE_SITE_SETTINGS_MUTATION : UPDATE_SITE_SETTINGS_MUTATION;
    const run = async (payload: SiteSettingsInput) => {
      const response = (await client.graphql({
        query,
        variables: { input: payload },
        authMode: 'userPool',
      })) as GraphQLResult<CreateSiteSettingsResult & UpdateSiteSettingsResult>;

      if (response.errors?.length) {
        throw new Error(
          response.errors
            .map((error: { message?: string | null }) => error.message?.trim())
            .filter((message: string | undefined): message is string => Boolean(message))
            .join(' '),
        );
      }

      const id =
        mode === 'create'
          ? response.data?.createSiteSettings?.id
          : response.data?.updateSiteSettings?.id;
      if (!id) {
        throw new Error(
          mode === 'create'
            ? 'SiteSettings record was not created.'
            : 'SiteSettings record was not updated.',
        );
      }
      return id;
    };

    try {
      return await run(input);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      const meta = typeof input.metaDescription === 'string' ? input.metaDescription.trim() : '';
      if (meta && /unknown field|cannot query field|metaDescription/i.test(message)) {
        const withoutMeta = { ...input };
        delete withoutMeta.metaDescription;
        const id = await run(withoutMeta);
        this.lastMutationWarning =
          'Saved, but metaDescription is not on the live CMS API yet and was skipped. ' +
          'Ask IT to redeploy the TowCms stack, or use SiteCopy key siteMetaDescription.';
        return id;
      }
      throw error;
    }
  }

  async saveSiteSettings(input: SiteSettingsInput): Promise<string> {
    if (input.id) {
      return this.updateSiteSettings({ ...input, id: input.id });
    }
    return this.createSiteSettings(input);
  }
}
