'use client';

import { useState } from 'react';
import { Loader2, PlayCircle } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { useAuth } from '@/contexts/auth-context';
import { demoLogin } from '@/lib/data/store';

/** One-click sign-in to the demo shop. */
export function TryDemoButton({ children = 'Try the live demo', ...props }: ButtonProps) {
    const { login } = useAuth();
    const [busy, setBusy] = useState(false);
    return (
        <Button
            {...props}
            disabled={busy || props.disabled}
            onClick={async () => {
                setBusy(true);
                try {
                    await login(demoLogin);
                } catch {
                    setBusy(false);
                }
            }}
        >
            {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <PlayCircle className="mr-2 size-4" />}
            {children}
        </Button>
    );
}
