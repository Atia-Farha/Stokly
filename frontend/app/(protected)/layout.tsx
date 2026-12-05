'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LayoutContent } from '@/components/layout-content';
import { useAuth } from '@/contexts/auth-context';
import { SubscriptionGuard } from '@/components/subscription-guard';
import { SubscriptionProvider } from '@/contexts/subscription-context';
import { hasSession } from '@/lib/data/session';
import { PageSkeleton } from '@/components/ui/page-primitives';

function ProtectedContent({ children }: { children: React.ReactNode }) {
    const { isAuthenticated, isLoading } = useAuth();
    const router = useRouter();

    useEffect(() => {
        // Also check the stored session as a fallback during navigation
        const hasToken = hasSession();
        if (!isLoading && !isAuthenticated && !hasToken) {
            router.push('/auth/login');
        }
    }, [isAuthenticated, isLoading, router]);

    // Show loading state while checking authentication
    if (isLoading) {
        return (
            <div className="min-h-screen bg-background p-6 sm:p-10">
                <PageSkeleton />
            </div>
        );
    }

    // Don't render children if not authenticated (redirect in progress)
    // Also check the stored session to prevent flicker during navigation
    const hasToken = hasSession();
    if (!isAuthenticated && !hasToken) {
        return null;
    }

    return (
        <SubscriptionProvider>
            <SubscriptionGuard>
                <LayoutContent>{children}</LayoutContent>
            </SubscriptionGuard>
        </SubscriptionProvider>
    );
}

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
    return <ProtectedContent>{children}</ProtectedContent>;
}
