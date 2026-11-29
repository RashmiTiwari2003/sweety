import { useEffect, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, TextField, Typography } from '@mui/material';
import { useGetPatientDoctorQuery, useConnectDoctorMutation, useDisconnectDoctorMutation } from './api.js';

export default function MyDoctor({ onUnauthorized }) {
    const [email, setEmail] = useState('');
    const [confirmEmail, setConfirmEmail] = useState('');
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const { data, error: listError, isLoading } = useGetPatientDoctorQuery();
    const [connectDoctor, { isLoading: connecting }] = useConnectDoctorMutation();
    const [disconnectDoctor, { isLoading: removing }] = useDisconnectDoctorMutation();
    const doctor = data?.doctor;

    useEffect(() => {
        if (listError?.status === 401) onUnauthorized();
    }, [listError, onUnauthorized]);

    async function connect() {
        setError('');
        setNotice('');

        try {
            const { doctor } = await connectDoctor(confirmEmail).unwrap();
            setNotice(`Connected to ${doctor.name}.`);
            setEmail('');
            setConfirmEmail('');
        } catch (error) {
            if (error.status === 401) {
                onUnauthorized();
            } else {
                setConfirmEmail('');
                setError(error.data?.message || 'Could not connect to the doctor.');
            }
        }
    }

    async function remove(doctor) {
        setError('');
        setNotice('');

        try {
            await disconnectDoctor(doctor.id).unwrap();
            setNotice(`Disconnected from ${doctor.name}.`);
        } catch (error) {
            if (error.status === 401) {
                onUnauthorized();
            } else {
                setError(error.data?.message || 'Could not disconnect the doctor.');
            }
        }
    }

    return (
        <Box sx={{ maxWidth: '45rem' }}>
            <Typography variant="h1" sx={{ fontSize: 'clamp(1.85rem, 4vw, 2.65rem)', mb: 2 }}>
                My doctor
            </Typography>
            <Paper variant="outlined" sx={{ p: 3 }}>
                <Typography variant="h2">Connect with your doctor</Typography>
                <Typography color="text.secondary" sx={{ mt: 1 }}>
                    Connect one doctor to give them read-only access to your reports and chart.
                </Typography>
                {data && !doctor && (
                    <Stack component="form" direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 2 }}
                        onSubmit={(event) => { event.preventDefault(); setConfirmEmail(email.trim()); }}>
                        <TextField id="doctor-email" label="Doctor’s email" type="email" value={email}
                            onChange={(event) => setEmail(event.target.value)} required fullWidth size="small" />
                        <Button type="submit" variant="contained" sx={{ flexShrink: 0 }} disabled={connecting}>Connect doctor</Button>
                    </Stack>
                )}
                {(error || listError) && <Alert severity="error" sx={{ mt: 2 }}>{error || listError.data?.message}</Alert>}
                {notice && <Alert severity="success" role="status" sx={{ mt: 2 }}>{notice}</Alert>}

                <Typography variant="h2" sx={{ mt: 3 }}>Connected doctor</Typography>
                {isLoading && <Typography color="text.secondary" role="status" sx={{ mt: 1 }}>Loading…</Typography>}
                {data && !doctor && (
                    <Typography color="text.secondary" sx={{ mt: 1 }}>No doctor connected yet.</Typography>
                )}
                {doctor && (
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}
                        justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }}
                        sx={{ mt: 1.5, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
                        <Box sx={{ minWidth: 0 }}>
                            <Typography sx={{ fontWeight: 650 }}>{doctor.name}</Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{doctor.email}</Typography>
                        </Box>
                        <Button variant="outlined" color="error" onClick={() => remove(doctor)} disabled={removing}>
                            Disconnect
                        </Button>
                    </Stack>
                )}
            </Paper>
            <Dialog open={Boolean(confirmEmail)} onClose={() => { if (!connecting) setConfirmEmail(''); }}>
                <DialogTitle>Connect with this doctor?</DialogTitle>
                <DialogContent>
                    <Typography sx={{ overflowWrap: 'anywhere' }}>{confirmEmail} will be able to view your glucose reports.</Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setConfirmEmail('')} disabled={connecting}>Cancel</Button>
                    <Button onClick={connect} variant="contained" disabled={connecting}>Confirm connection</Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
