import { clone, delay, nowIso } from './data/query';
import { tables, update } from './data/store';
export interface OrganizationSettings {
    id: string;
    name: string;
    description?: string;
    website?: string;
    phone?: string;
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
    logo?: string;
    isActive: boolean;
    // Courier Service API credentials
    steadfastApiKey?: string;
    steadfastSecretKey?: string;
    pathaoClientId?: string;
    pathaoClientSecret?: string;
    pathaoUsername?: string;
    pathaoPassword?: string;
    // Read-only Pathao tokens (managed by backend)
    pathaoAccessToken?: string;
    pathaoRefreshToken?: string;
    pathaoTokenExpiresAt?: string;
    redxApiKey?: string;
    redxEnvironment?: string;
    createdAt: string;
    updatedAt: string;
}

export interface UpdateOrganizationSettingsData {
    name?: string;
    description?: string;
    website?: string;
    phone?: string;
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
    logo?: string;
    // Courier Service API credentials
    steadfastApiKey?: string;
    steadfastSecretKey?: string;
    pathaoClientId?: string;
    pathaoClientSecret?: string;
    pathaoUsername?: string;
    pathaoPassword?: string;
    redxApiKey?: string;
    redxEnvironment?: string;
}

export interface CourierConnectionTest {
    success: boolean;
    balance?: number | null;
    stores?: any;
    error?: string;
    message?: string;
}

class SettingsService {
    async getOrganizationSettings(): Promise<OrganizationSettings> {
        await delay();
        return clone(tables().organization);
    }

    async updateOrganizationSettings(data: UpdateOrganizationSettingsData): Promise<OrganizationSettings> {
        await delay();
        return update((db) => {
            Object.assign(db.organization, data, { updatedAt: nowIso() });
            if (data.name) db.storefront.site.name = data.name;
            return clone(db.organization);
        });
    }

    // Courier provider credentials are checked locally: present means connected.
    async testCourierConnection(provider: 'steadfast' | 'pathao'): Promise<CourierConnectionTest> {
        await delay(500);
        const organization = tables().organization;
        const configured = provider === 'steadfast' ? !!organization.steadfastApiKey : !!organization.pathaoClientId;
        if (!configured)
            return {
                success: false,
                error: `Add your ${provider === 'steadfast' ? 'Steadfast' : 'Pathao'} credentials first`,
            };
        return provider === 'steadfast'
            ? { success: true, balance: 12850, message: 'Connected to Steadfast (demo account)' }
            : {
                  success: true,
                  stores: [{ store_id: 101, store_name: 'Shapla Mart — Dhanmondi' }],
                  message: 'Connected to Pathao (demo account)',
              };
    }

    async removeCourierCredentials(provider: 'steadfast' | 'pathao' | 'redx'): Promise<OrganizationSettings> {
        await delay();
        return update((db) => {
            const organization = db.organization;
            if (provider === 'steadfast') Object.assign(organization, { steadfastApiKey: '', steadfastSecretKey: '' });
            if (provider === 'pathao')
                Object.assign(organization, {
                    pathaoClientId: '',
                    pathaoClientSecret: '',
                    pathaoUsername: '',
                    pathaoPassword: '',
                });
            if (provider === 'redx') Object.assign(organization, { redxApiKey: '' });
            organization.updatedAt = nowIso();
            return clone(organization);
        });
    }
}

export const settingsService = new SettingsService();
