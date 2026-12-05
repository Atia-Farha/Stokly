import { clone, delay, newId, nowIso } from './data/query';
import { tables, update, type DataTables } from './data/store';
import { PermissionModuleType, UserPermission } from './types';
import { PermissionPayload } from './permission-helpers';

function isPrivileged(data: DataTables, userId: string) {
    const user = data.team.find((member) => member.id === userId) || (data.user.id === userId ? data.user : undefined);
    return user?.role === 'owner' || user?.role === 'admin';
}

function fullAccess(userId: string, module: PermissionModuleType): UserPermission {
    return {
        id: `perm_${userId}_${module}`,
        userId,
        module,
        canView: true,
        canCreate: true,
        canEdit: true,
        canDelete: true,
        createdAt: nowIso(),
        updatedAt: nowIso(),
    };
}

class PermissionsService {
    // Get permissions for a specific user
    async getUserPermissions(userId: string): Promise<UserPermission[]> {
        await delay(60);
        const data = tables();
        if (isPrivileged(data, userId)) return Object.values(PermissionModuleType).map((module) => fullAccess(userId, module));
        return clone(data.permissions.filter((permission) => permission.userId === userId));
    }

    // Update a user's permission for a specific module
    async updatePermission(userId: string, module: PermissionModuleType, permission: PermissionPayload): Promise<UserPermission> {
        await delay();
        return update((db) => {
            let existing = db.permissions.find((item) => item.userId === userId && item.module === module);
            if (!existing) {
                existing = {
                    id: newId('perm'),
                    userId,
                    module,
                    canView: false,
                    canCreate: false,
                    canEdit: false,
                    canDelete: false,
                    createdAt: nowIso(),
                    updatedAt: nowIso(),
                };
                db.permissions.push(existing);
            }
            Object.assign(existing, permission, { updatedAt: nowIso() });
            return clone(existing);
        });
    }

    // Delete a user's permission for a specific module
    async deletePermission(userId: string, module: PermissionModuleType): Promise<void> {
        await delay();
        update((db) => {
            db.permissions = db.permissions.filter((item) => !(item.userId === userId && item.module === module));
        });
    }

    // Get all users with their permissions for a specific module
    async getModulePermissions(module: PermissionModuleType): Promise<{ userId: string; user: any; permission: UserPermission }[]> {
        await delay();
        const data = tables();
        return clone(
            data.team
                .filter((user) => user.role === 'staff')
                .map((user) => ({
                    userId: user.id,
                    user,
                    permission: data.permissions.find((item) => item.userId === user.id && item.module === module) || {
                        id: `perm_${user.id}_${module}`,
                        userId: user.id,
                        module,
                        canView: false,
                        canCreate: false,
                        canEdit: false,
                        canDelete: false,
                        createdAt: user.createdAt,
                        updatedAt: user.createdAt,
                    },
                }))
        );
    }

    // Check if a user has specific permission for a module
    async checkUserPermission(userId: string, module: PermissionModuleType, action: 'view' | 'create' | 'edit' | 'delete'): Promise<boolean> {
        await delay(30);
        const data = tables();
        if (isPrivileged(data, userId)) return true;
        const permission = data.permissions.find((item) => item.userId === userId && item.module === module);
        if (!permission) return false;
        return {
            view: permission.canView,
            create: permission.canCreate,
            edit: permission.canEdit,
            delete: permission.canDelete,
        }[action];
    }
}

export const permissionsService = new PermissionsService();
