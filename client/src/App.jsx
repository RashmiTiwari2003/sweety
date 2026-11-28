import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { request, signOut } from './api.js';
import AuthForm from './AuthForm.jsx';
import Readings from './Readings.jsx';

export default function App() {
    const [user, setUser] = useState(null);
    const [checkingSession, setCheckingSession] = useState(true);
    const [signingOut, setSigningOut] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        request('/auth/me')
            .then(({ user }) => setUser(user))
            .catch((error) => {
                if (error.status !== 401) {
                    setError(error.message);
                }
            })
            .finally(() => setCheckingSession(false));
    }, []);

    function login(user) {
        setError('');
        setUser(user);
    }

    const expireSession = useCallback(() => {
        setUser(null);
        setError('Your session has expired. Sign in to continue.');
    }, []);

    async function logout() {
        setSigningOut(true);
        setError('');

        try {
            await signOut();
            setUser(null);
        } catch (error) {
            setError(error.message);
        } finally {
            setSigningOut(false);
        }
    }

    return (
        <>
            <Box role="banner" sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, minHeight: '4.5rem', maxWidth: '76rem', mx: 'auto', py: 1.5, px: 'clamp(1rem, 4vw, 2rem)' }}>
                    <Typography sx={{ fontSize: '1.5rem', fontWeight: 800, letterSpacing: '-.05em', '& span': { color: '#348767' } }}>
                        Sweety<span>.</span>
                    </Typography>
                    {user && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 'clamp(.6rem, 3vw, 1.1rem)', minWidth: 0 }}>
                            <Typography noWrap color="text.secondary">{user.name}</Typography>
                            <Button variant="outlined" onClick={logout} disabled={signingOut} sx={{ flexShrink: 0 }}>
                                {signingOut ? 'Signing out…' : 'Sign out'}
                            </Button>
                        </Box>
                    )}
                </Box>
            </Box>

            <Box role="main" sx={user
                ? { maxWidth: '76rem', mx: 'auto', py: 'clamp(1.75rem, 5vw, 3.75rem)', px: 'clamp(1rem, 4vw, 2rem)' }
                : { maxWidth: '32rem', mx: 'auto', pt: 'clamp(2.5rem, 10vh, 6rem)', px: 2, pb: 4 }}>
                {error && <Alert icon={false} severity="error" sx={{ mb: 2 }}>{error}</Alert>}
                {checkingSession && <Typography color="text.secondary" role="status">Loading Sweety…</Typography>}
                {!checkingSession && user && <Readings onUnauthorized={expireSession} />}
                {!checkingSession && !user && <AuthForm onLogin={login} />}
            </Box>
        </>
    );
}
