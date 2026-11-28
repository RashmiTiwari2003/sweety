import { useState } from 'react';
import { Alert, Box, Button, IconButton, InputAdornment, Link, Paper, Stack, TextField, Typography } from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { request } from './api.js';

const labelSx = { fontSize: '.94rem', fontWeight: 650 };

export default function AuthForm({ onLogin }) {
    const [registering, setRegistering] = useState(false);
    const [form, setForm] = useState({ name: '', email: '', password: '' });
    const [showPassword, setShowPassword] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    function changeField(event) {
        const { name, value } = event.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    }

    function changeMode() {
        setRegistering((prev) => !prev);
        setForm((prev) => ({ ...prev, password: '' }));
        setShowPassword(false);
        setError('');
        setNotice('');
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setError('');
        setNotice('');
        setBusy(true);

        try {
            if (registering) {
                await request('/auth/register', {
                    method: 'POST',
                    body: form,
                    auth: false
                });
                setRegistering(false);
                setForm((prev) => ({ ...prev, password: '' }));
                setShowPassword(false);
                setNotice('Account created. Sign in to start tracking your readings.');
            } else {
                const { email, password } = form;
                const { user } = await request('/auth/login', {
                    method: 'POST',
                    body: { email, password },
                    auth: false
                });
                onLogin(user);
            }
        } catch (error) {
            setError(error.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <Paper variant="outlined" sx={{ p: 'clamp(1.25rem, 5vw, 2.4rem)' }}>
            <Typography variant="h1" sx={{ fontSize: 'clamp(1.65rem, 4vw, 2.15rem)' }}>
                {registering ? 'Create your account' : 'Sign in to Sweety'}
            </Typography>
            <Typography color="text.secondary" sx={{ mt: '.55rem', lineHeight: 1.55 }}>
                Keep your blood glucose readings in one place.
            </Typography>

            {notice && <Alert icon={false} severity="success" role="status" sx={{ mt: '.9rem' }}>{notice}</Alert>}

            <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: '1.3rem' }}>
                {registering && (
                    <Stack sx={{ gap: '.42rem' }}>
                        <Typography component="label" htmlFor="auth-name" sx={labelSx}>Name</Typography>
                        <TextField id="auth-name" name="name" autoComplete="name" value={form.name} onChange={changeField} required />
                    </Stack>
                )}
                <Stack sx={{ gap: '.42rem' }}>
                    <Typography component="label" htmlFor="auth-email" sx={labelSx}>Email</Typography>
                    <TextField id="auth-email" name="email" type="email" autoComplete="email"
                        value={form.email} onChange={changeField} required />
                </Stack>
                <Stack sx={{ gap: '.42rem' }}>
                    <Typography component="label" htmlFor="auth-password" sx={labelSx}>
                        Password
                    </Typography>
                    <TextField
                        id="auth-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={registering ? 'new-password' : 'current-password'}
                        value={form.password}
                        onChange={changeField}
                        required
                        slotProps={{
                            input: {
                                endAdornment: (
                                    <InputAdornment position="end">
                                        <IconButton
                                            type="button"
                                            edge="end"
                                            size="small"
                                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                                            aria-controls="auth-password"
                                            onClick={() => setShowPassword((prev) => !prev)}
                                        >
                                            {showPassword ? <VisibilityOffOutlinedIcon fontSize="small" /> : <VisibilityOutlinedIcon fontSize="small" />}
                                        </IconButton>
                                    </InputAdornment>
                                )
                            }
                        }}
                    />
                </Stack>

                {error && <Alert icon={false} severity="error">{error}</Alert>}
                <Button type="submit" variant="contained" disabled={busy}>
                    {busy ? 'Please wait…' : registering ? 'Create account' : 'Sign in'}
                </Button>
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.6rem', mt: '1.35rem', pt: '1.05rem', borderTop: 1, borderColor: 'divider', color: 'text.secondary' }}>
                {registering ? 'Already have an account?' : 'New to Sweety?'}
                <Link component="button" type="button" onClick={changeMode} disabled={busy}>
                    {registering ? 'Sign in' : 'Create an account'}
                </Link>
            </Box>
        </Paper>
    );
}
