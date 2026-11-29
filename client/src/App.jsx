import { lazy, Suspense, useCallback, useState } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { useDispatch } from 'react-redux';
import { api, useAuthCheckQuery, useLogoutMutation } from './api.js';
import AuthForm from './AuthForm.jsx';

const Readings = lazy(() => import('./Readings.jsx'));
const MyDoctor = lazy(() => import('./MyDoctor.jsx'));
const Reports = lazy(() => import('./Reports.jsx'));

export default function App() {
    const [view, setView] = useState('readings');
    const [error, setError] = useState('');
    const dispatch = useDispatch();
    const { currentData, error: sessionError, isFetching: checkingSession } = useAuthCheckQuery();
    const [logout, { isLoading: signingOut }] = useLogoutMutation();
    const user = sessionError?.status === 401 ? null : currentData?.user;
    const isDoctor = user?.role === 'doctor';
    const showReadingHistory = user && !isDoctor && view === 'readings';
    const message = error || (sessionError?.status !== 401 && sessionError?.data?.message);

    function handleLogin() {
        setView('readings');
        setError('');
    }

    const expireSession = useCallback(() => {
        dispatch(api.util.resetApiState());
        setError('Your session has expired. Sign in to continue.');
    }, [dispatch]);

    async function handleLogout() {
        setError('');

        try {
            await logout().unwrap();
            dispatch(api.util.resetApiState());
        } catch (error) {
            setError(error.data?.message || 'Could not sign out. Please try again.');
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
                            <Button variant="outlined" onClick={handleLogout} disabled={signingOut} sx={{ flexShrink: 0 }}>
                                {signingOut ? 'Signing out…' : 'Sign out'}
                            </Button>
                        </Box>
                    )}
                </Box>
            </Box>

            <Box role="main" sx={user
                ? {
                    maxWidth: '76rem', mx: 'auto', pt: { xs: 1.5, sm: 2 }, pb: { xs: 3, sm: 5 }, px: 'clamp(1rem, 4vw, 2rem)',
                    ...(showReadingHistory && {
                        display: { md: 'flex' }, flexDirection: 'column',
                        height: { md: 'calc(100dvh - 4.5rem)' }, minHeight: { md: '32rem' }
                    })
                }
                : { maxWidth: '32rem', mx: 'auto', pt: 'clamp(2.5rem, 10vh, 6rem)', px: 2, pb: 4 }}>
                {message && <Alert icon={false} severity="error" sx={{ mb: 2 }}>{message}</Alert>}
                {checkingSession && !user && <Typography color="text.secondary" role="status">Loading Sweety…</Typography>}
                {user && (
                    <>
                        {!isDoctor && (
                            <Box role="navigation" aria-label="Tracker" sx={{ display: 'flex', gap: 1, mb: 1.5 }}>
                                <Button variant={view === 'readings' ? 'contained' : 'text'} aria-pressed={view === 'readings'}
                                    onClick={() => setView('readings')}>Readings</Button>
                                <Button variant={view === 'reports' ? 'contained' : 'text'} aria-pressed={view === 'reports'}
                                    onClick={() => setView('reports')}>Reports</Button>
                                <Button variant={view === 'myDoctor' ? 'contained' : 'text'} aria-pressed={view === 'myDoctor'}
                                    onClick={() => setView('myDoctor')}>My doctor</Button>
                            </Box>
                        )}
                        <Suspense fallback={<Typography color="text.secondary" role="status">Loading…</Typography>}>
                            {(isDoctor || view === 'reports') && <Reports onUnauthorized={expireSession} isDoctor={isDoctor} />}
                            {!isDoctor && view === 'myDoctor' && <MyDoctor onUnauthorized={expireSession} />}
                            {showReadingHistory && <Readings onUnauthorized={expireSession} />}
                        </Suspense>
                    </>
                )}
                {!checkingSession && !user && <AuthForm onLogin={handleLogin} />}
            </Box>
        </>
    );
}
