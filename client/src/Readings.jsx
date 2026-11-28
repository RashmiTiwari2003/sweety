import { useEffect, useState } from 'react';
import {
    Alert, Box, Button, Link, Paper, Stack, Table, TableBody, TableCell, TableContainer,
    TableHead, TableRow, TextField, Typography
} from '@mui/material';
import { request } from './api.js';

const slots = {
    morning: 'Morning (fasting)',
    after_breakfast: 'After breakfast',
    after_lunch: 'After lunch',
    after_dinner: 'After dinner'
};

const dateInputFormat = new Intl.DateTimeFormat('sv-SE', {
    timeZone: __APP_TIME_ZONE__,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
});

const dateDisplayFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
const panelSx = { minWidth: 0, p: 'clamp(1rem, 3vw, 1.65rem)' };
const labelSx = { fontSize: '.94rem', fontWeight: 650 };
const cellSx = { px: { xs: .5, sm: .9 }, py: 1.4, fontSize: '.9rem', borderColor: 'divider' };

function emptyForm(date = dateInputFormat.format()) {
    return { date, slot: 'morning', value: '' };
}

export default function Readings({ onUnauthorized }) {
    const [form, setForm] = useState(emptyForm);
    const [editingId, setEditingId] = useState(null);
    const [page, setPage] = useState(1);
    const [reload, setReload] = useState(0);
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [formError, setFormError] = useState('');
    const [listError, setListError] = useState('');
    const [notice, setNotice] = useState('');

    useEffect(() => {
        let active = true;
        setLoading(true);
        setListError('');

        request(`/readings?page=${page}&limit=20`)
            .then((data) => {
                if (active) {
                    setResult(data);
                }
            })
            .catch((error) => {
                if (active) {
                    if (error.status === 401) {
                        onUnauthorized();
                    } else {
                        setListError(error.message);
                    }
                }
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, [page, reload, onUnauthorized]);

    function changeField(event) {
        const { name, value } = event.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        setFormError('');
    }

    function cancelEdit() {
        setEditingId(null);
        setForm(emptyForm());
        setFormError('');
    }

    function edit(reading) {
        setEditingId(reading.id);
        setForm({ date: reading.date, slot: reading.slot, value: String(reading.value) });
        setFormError('');
        setNotice('');
        document.getElementById('reading-date').focus();
    }

    async function save(event) {
        event.preventDefault();
        setBusy(true);
        setFormError('');
        setNotice('');

        try {
            await request(editingId ? `/readings/${editingId}` : '/readings', {
                method: editingId ? 'PUT' : 'POST',
                body: { ...form, value: form.value === '' ? null : Number(form.value) }
            });

            setNotice(editingId ? 'Reading updated.' : 'Reading added.');
            setForm(emptyForm(form.date));
            setEditingId(null);
            if (!editingId) {
                setPage(1);
            }
            setReload((count) => count + 1);
        } catch (error) {
            if (error.status === 401) {
                onUnauthorized();
            } else {
                setFormError(error.message);
            }
        } finally {
            setBusy(false);
        }
    }

    async function remove(reading) {
        if (!window.confirm(`Delete the ${slots[reading.slot]} reading?`)) {
            return;
        }

        setBusy(true);
        setListError('');
        setNotice('');

        try {
            await request(`/readings/${reading.id}`, { method: 'DELETE' });

            if (editingId === reading.id) {
                cancelEdit();
            }
            if (page > 1 && result.readings.length === 1) {
                setPage(page - 1);
            }
            setNotice('Reading deleted.');
            setReload((count) => count + 1);
        } catch (error) {
            if (error.status === 401) {
                onUnauthorized();
            } else {
                setListError(error.message);
            }
        } finally {
            setBusy(false);
        }
    }

    const currentPage = result?.pagination.page === page ? result : null;
    const readings = currentPage?.readings ?? [];

    return (
        <>
            <Box sx={{ mb: '1.65rem' }}>
                <Typography variant="h1" sx={{ fontSize: 'clamp(1.85rem, 4vw, 2.65rem)' }}>
                    Glucose readings
                </Typography>
                <Typography color="text.secondary" sx={{ mt: '.55rem' }}>
                    Record one reading per time slot, up to four each day.
                </Typography>
            </Box>
            {notice && <Alert icon={false} severity="success" role="status" sx={{ mb: 2 }}>{notice}</Alert>}

            <Box sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(17rem, .72fr) minmax(0, 1.35fr)' },
                alignItems: 'start',
                gap: '1.25rem'
            }}>
                <Paper variant="outlined" sx={panelSx}>
                    <Typography variant="h2">{editingId ? 'Edit reading' : 'Add a reading'}</Typography>
                    <Box component="form" onSubmit={save} noValidate sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: '1.3rem' }}>
                        <Stack sx={{ gap: '.42rem' }}>
                            <Typography component="label" htmlFor="reading-date" sx={labelSx}>Date</Typography>
                            <TextField id="reading-date" type="date" name="date" value={form.date}
                                onChange={changeField} disabled={busy} slotProps={{ htmlInput: { max: dateInputFormat.format() } }} />
                        </Stack>
                        <Stack sx={{ gap: '.42rem' }}>
                            <Typography component="label" htmlFor="reading-slot" sx={labelSx}>Time slot</Typography>
                            <TextField id="reading-slot" select name="slot" value={form.slot} onChange={changeField}
                                disabled={busy} slotProps={{ select: { native: true } }}>
                                {Object.entries(slots).map(([value, label]) => (
                                    <option key={value} value={value}>{label}</option>
                                ))}
                            </TextField>
                        </Stack>
                        <Stack sx={{ gap: '.42rem' }}>
                            <Typography component="label" htmlFor="reading-value" sx={labelSx}>Glucose value (mg/dl)</Typography>
                            <TextField id="reading-value" type="number" name="value" value={form.value}
                                onChange={changeField} disabled={busy}
                                slotProps={{ htmlInput: { min: 40, max: 600, step: 1, inputMode: 'numeric' } }} />
                        </Stack>

                        {formError && <Alert icon={false} severity="error">{formError}</Alert>}
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '.6rem' }}>
                            <Button type="submit" variant="contained" disabled={busy}>
                                {editingId ? 'Save changes' : 'Add reading'}
                            </Button>
                            {editingId && (
                                <Button type="button" variant="outlined" onClick={cancelEdit} disabled={busy}>
                                    Cancel
                                </Button>
                            )}
                        </Box>
                    </Box>
                </Paper>

                <Paper variant="outlined" sx={panelSx} aria-busy={loading}>
                    <Typography variant="h2">Reading history</Typography>
                    {listError && <Alert icon={false} severity="error" sx={{ mt: '.9rem' }}>{listError}</Alert>}
                    {loading && <Typography color="text.secondary" sx={{ mt: '.9rem' }} role="status">Loading readings…</Typography>}
                    {!loading && !listError && !readings.length && (
                        <Typography color="text.secondary" sx={{ mt: 2, p: '1.25rem', bgcolor: 'background.default', borderRadius: '.55rem' }}>
                            {page === 1 ? 'Your readings will appear here once you add one.' : 'There are no readings on this page.'}
                        </Typography>
                    )}
                    {!loading && readings.length > 0 && (
                        <TableContainer sx={{ mt: '.75rem' }}>
                            <Table size="small">
                                <TableHead>
                                    <TableRow>
                                        {['Date', 'Time slot', 'mg/dl', 'Actions'].map((column) => (
                                            <TableCell key={column} sx={{ ...cellSx, fontWeight: 650, color: 'text.secondary' }}>
                                                {column}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                </TableHead>
                                <TableBody sx={{ '& tr:last-child td': { borderBottom: 0 } }}>
                                    {readings.map((reading) => (
                                        <TableRow key={reading.id}>
                                            <TableCell sx={cellSx}>
                                                {dateDisplayFormat.format(new Date(`${reading.date}T00:00:00Z`))}
                                            </TableCell>
                                            <TableCell sx={cellSx}>{slots[reading.slot]}</TableCell>
                                            <TableCell sx={{ ...cellSx, fontWeight: 750, fontVariantNumeric: 'tabular-nums' }}>
                                                {reading.value}
                                            </TableCell>
                                            <TableCell sx={cellSx}>
                                                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0, sm: 1.4 }} alignItems="flex-start">
                                                    <Link component="button" type="button" onClick={() => edit(reading)} disabled={busy}>Edit</Link>
                                                    <Link component="button" type="button" color="error.main" onClick={() => remove(reading)} disabled={busy}>Delete</Link>
                                                </Stack>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                    {!loading && (page > 1 || currentPage?.pagination.hasNext) && (
                        <Box role="navigation" aria-label="Reading pages" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, borderTop: 1, borderColor: 'divider', mt: 2, pt: 2 }}>
                            <Button variant="outlined" onClick={() => setPage(page - 1)} disabled={busy || page === 1}>
                                Previous
                            </Button>
                            <Typography color="text.secondary">Page {page}</Typography>
                            <Button variant="outlined" onClick={() => setPage(page + 1)} disabled={busy || !currentPage?.pagination.hasNext}>
                                Next
                            </Button>
                        </Box>
                    )}
                </Paper>
            </Box>
        </>
    );
}
