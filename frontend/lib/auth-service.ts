import { clone, delay, fail, newId, nowIso } from './data/query';
import { tables, update, type DataTables, type StoredUser } from './data/store';
import { endSession } from './data/session';
import { InvitationStatus, UserStatus } from './types';
import { RegisterRequest, LoginRequest, LoginResponse, VerifyEmailRequest, ForgotPasswordRequest, ResendVerificationRequest, ResetPasswordRequest, ChangePasswordRequest, InviteUserRequest, AcceptInvitationRequest, User, ApiResponse, Invitation } from './types';

/** The signed-in user with their organization and subscription, as the profile endpoint returns it. */
export function currentUser(data: DataTables = tables()): User {
    const { organization, subscription } = data;
    return clone({
        ...data.user,
        organization: {
            id: organization.id,
            name: organization.name,
            description: organization.description,
            website: organization.website,
            phone: organization.phone,
            address: organization.address,
            city: organization.city,
            state: organization.state,
            country: organization.country,
            postalCode: organization.postalCode,
            logo: organization.logo,
            isActive: organization.isActive,
            subscription,
            createdAt: organization.createdAt,
        },
    }) as User;
}

const ok = (message: string): ApiResponse => ({ message });

function withRelations(data: DataTables, invitation: DataTables['invitations'][number]): Invitation {
    const inviter = data.team.find((user) => user.id === invitation.invitedById) || data.user;
    const { invitedById: _invitedById, ...rest } = invitation;
    return { ...rest, organization: currentUser(data).organization!, invitedBy: inviter as User };
}

export const authService = {
    // Authentication. The demo accepts any credentials and signs in as the shop owner.
    async register(data: RegisterRequest): Promise<ApiResponse> {
        await delay();
        if (!data.email || !data.password) fail(400, 'Email and password are required');
        update((db) => {
            db.user.firstName = data.firstName || db.user.firstName;
            db.user.lastName = data.lastName || db.user.lastName;
            if (data.organizationName) db.organization.name = data.organizationName;
        });
        return ok('Registration successful. Check your email to verify your account.');
    },

    async login(data: LoginRequest): Promise<LoginResponse> {
        await delay(350);
        if (!data.email?.trim()) fail(400, 'Enter your email address');
        return { accessToken: newId('session'), user: currentUser() };
    },

    async verifyEmail(_data: VerifyEmailRequest): Promise<ApiResponse> {
        await delay();
        update((db) => {
            db.user.isEmailVerified = true;
        });
        return ok('Email verified successfully');
    },

    async forgotPassword(_data: ForgotPasswordRequest): Promise<ApiResponse> {
        await delay();
        return ok('If an account exists for this email, a reset link has been sent.');
    },

    async resendVerification(_data: ResendVerificationRequest): Promise<ApiResponse> {
        await delay();
        return ok('Verification email sent');
    },

    async resetPassword(_data: ResetPasswordRequest): Promise<ApiResponse> {
        await delay();
        return ok('Password reset successfully. You can now log in.');
    },

    async changePassword(data: ChangePasswordRequest): Promise<ApiResponse> {
        await delay();
        if (!data.newPassword || data.newPassword.length < 6) fail(400, 'Choose a password with at least 6 characters');
        return ok('Password changed successfully');
    },

    async getProfile(): Promise<User> {
        await delay(80);
        return currentUser();
    },

    async updateLocale(locale: 'en' | 'bn'): Promise<{ locale: 'en' | 'bn' }> {
        await delay(60);
        update((db) => {
            db.user.locale = locale;
        });
        return { locale };
    },

    // Invitations
    async inviteUser(data: InviteUserRequest): Promise<ApiResponse> {
        await delay();
        update((db) => {
            const email = data.email.trim().toLowerCase();
            if (db.team.some((user) => user.email.toLowerCase() === email)) fail(409, 'This person is already on your team');
            if (db.invitations.some((invitation) => invitation.email.toLowerCase() === email && invitation.status === 'pending')) fail(409, 'An invitation is already pending for this email');
            db.invitations.push({
                id: newId('inv'),
                email,
                role: data.role,
                status: InvitationStatus.PENDING,
                expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
                invitedById: db.user.id,
                createdAt: nowIso(),
            });
        });
        return ok('Invitation sent successfully');
    },

    async acceptInvitation(data: AcceptInvitationRequest): Promise<ApiResponse> {
        await delay();
        update((db) => {
            const invitation = db.invitations.find((item) => item.status === 'pending') || db.invitations[0];
            if (!invitation) return;
            invitation.status = InvitationStatus.ACCEPTED;
            invitation.acceptedAt = nowIso();
            const member: StoredUser = {
                id: newId('usr'),
                email: invitation.email,
                firstName: data.firstName || invitation.email.split('@')[0],
                lastName: data.lastName || '',
                role: invitation.role,
                status: UserStatus.ACTIVE,
                isEmailVerified: true,
                locale: 'en',
                organizationId: db.organization.id,
                createdAt: nowIso(),
            };
            db.team.push(member);
        });
        return ok('Invitation accepted');
    },

    async getInvitations(): Promise<Invitation[]> {
        await delay();
        const data = tables();
        return clone(data.invitations.map((invitation) => withRelations(data, invitation)));
    },

    async resendInvitation(invitationId: string): Promise<ApiResponse> {
        await delay();
        update((db) => {
            const invitation = db.invitations.find((item) => item.id === invitationId);
            if (!invitation) fail(404, 'Invitation not found');
            invitation.expiresAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
            invitation.status = InvitationStatus.PENDING;
        });
        return ok('Invitation resent');
    },

    async revokeInvitation(invitationId: string): Promise<ApiResponse> {
        await delay();
        update((db) => {
            const invitation = db.invitations.find((item) => item.id === invitationId);
            if (!invitation) fail(404, 'Invitation not found');
            invitation.status = InvitationStatus.REVOKED;
        });
        return ok('Invitation revoked');
    },

    // Logout
    logout(): void {
        endSession();
    },
};
