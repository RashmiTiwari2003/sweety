import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
    Alert, Box, Button, Link, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer,
    TableHead, TableRow, TextField, Typography
} from '@mui/material';
import { useAddReadingMutation, useDeleteReadingMutation, useGetReadingsQuery, useUpdateReadingMutation } from './api.js';

export const slots = {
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
const pageSizes = [10, 15, 25, 50];
const pageButtonSx = { '&[aria-disabled="true"]': { opacity: .5, cursor: 'default' } };
const cellSx = { px: { xs: .5, sm: .9 }, py: 1.4, fontSize: '.9rem', borderColor: 'divider' };

export function getToday() {
    return dateInputFormat.format();
}

export function formatReadingDate(date) {
    return dateDisplayFormat.format(new Date(`${date}T00:00:00Z`));
}

function emptyForm(date = getToday()) {
    return { date, slot: 'morning', value: '' };
}

export default function Readings({ onUnauthorized }) {
    const [form, setForm] = useState(emptyForm);
    const [editingId, setEditingId] = useState(null);
    const [{ page, limit }, setPagination] = useState({ page: 1, limit: 10 });
    const historyTable = useRef(null);
    const [formError, setFormError] = useState('');
    const [deleteError, setDeleteError] = useState('');
    const [notice, setNotice] = useState('');
    const { currentData: currentPage, isFetching: loading, error: queryError } = useGetReadingsQuery({ page, limit });
    const [addReading, { isLoading: adding }] = useAddReadingMutation();
    const [updateReading, { isLoading: updating }] = useUpdateReadingMutation();
    const [deleteReading, { isLoading: deleting }] = useDeleteReadingMutation();
    const busy = adding || updating || deleting;
    const listError = deleteError || queryError?.data?.message;
    const readings = currentPage?.readings ?? [];
    const cannotGoBack = busy || loading || page === 1;
    const cannotGoNext = busy || loading || !currentPage?.pagination.hasNext;

    function setPage(nextPage) {
        setPagination((prev) => ({ ...prev, page: nextPage }));
    }

    useLayoutEffect(() => {
        if (historyTable.current) historyTable.current.scrollTop = 0;
    }, [page, limit]);

    useEffect(() => {
        setDeleteError('');
    }, [page, limit]);

    useEffect(() => {
        if (queryError?.status === 401) onUnauthorized();
    }, [queryError, onUnauthorized]);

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
        setFormError('');
        setNotice('');

        try {
            const body = { ...form, value: form.value === '' ? null : Number(form.value) };

            if (editingId) {
                await updateReading({ id: editingId, body }).unwrap();
            } else {
                await addReading(body).unwrap();
            }

            setNotice(editingId ? 'Reading updated.' : 'Reading added.');
            setForm(emptyForm(form.date));
            setEditingId(null);
            if (!editingId) {
                setPage(1);
            }
        } catch (error) {
            if (error.status === 401) {
                onUnauthorized();
            } else {
                setFormError(error.data?.message || 'Could not save the reading.');
            }
        }
    }

    async function remove(reading) {
        if (!window.confirm(`Delete the ${slots[reading.slot]} reading?`)) {
            return;
        }

        setDeleteError('');
        setNotice('');

        try {
            await deleteReading(reading.id).unwrap();

            if (editingId === reading.id) {
                cancelEdit();
            }
            if (page > 1 && readings.length === 1) {
                setPage(page - 1);
            }
            setNotice('Reading deleted.');
        } catch (error) {
            if (error.status === 401) {
                onUnauthorized();
            } else {
                setDeleteError(error.data?.message || 'Could not delete the reading.');
            }
        }
    }

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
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
                flex: 1,
                minHeight: 0,
                gap: '1.25rem'
            }}>
                <Paper variant="outlined" sx={panelSx}>
                    <Typography variant="h2">{editingId ? 'Edit reading' : 'Add a reading'}</Typography>
                    <Box component="form" onSubmit={save} noValidate sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: '1.3rem' }}>
                        <Stack sx={{ gap: '.42rem' }}>
                            <Typography component="label" htmlFor="reading-date" sx={labelSx}>Date</Typography>
                            <TextField id="reading-date" type="date" name="date" value={form.date}
                                onChange={changeField} disabled={busy} slotProps={{ htmlInput: { max: getToday() } }} />
                        </Stack>
                        <Stack sx={{ gap: '.42rem' }}>
                            <TextField id="reading-slot" label="Time slot" select name="slot"
                                value={form.slot} onChange={changeField} disabled={busy}>
                                {Object.entries(slots).map(([value, label]) => (
                                    <MenuItem key={value} value={value}>{label}</MenuItem>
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

                <Paper variant="outlined" sx={{ ...panelSx, display: 'flex', flexDirection: 'column',
                    height: { xs: 'min(70dvh, 36rem)', md: '100%' }, minHeight: '17rem' }}>
                    <Typography variant="h2">Reading history</Typography>
                    {listError && <Alert icon={false} severity="error" sx={{ mt: 1 }}>{listError}</Alert>}
                    <TableContainer ref={historyTable} role="region" aria-label="Reading history table" tabIndex={0}
                        aria-busy={loading} sx={{ flex: 1, minHeight: 0, mt: 1, overflow: 'auto',
                            overscrollBehavior: 'contain', overflowAnchor: 'none', scrollbarGutter: 'stable' }}>
                        <Table size="small" stickyHeader>
                            <TableHead>
                                <TableRow>
                                    {['Date', 'Time slot', 'mg/dl', 'Actions'].map((column) => (
                                        <TableCell key={column} sx={{ ...cellSx, fontWeight: 650, color: 'text.secondary',
                                            bgcolor: 'background.paper' }}>
                                            {column}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            </TableHead>
                            <TableBody sx={{ '& tr:last-child td': { borderBottom: 0 } }}>
                                {readings.map((reading) => (
                                    <TableRow key={reading.id}>
                                        <TableCell sx={cellSx}>{formatReadingDate(reading.date)}</TableCell>
                                        <TableCell sx={cellSx}>{slots[reading.slot]}</TableCell>
                                        <TableCell sx={{ ...cellSx, fontWeight: 750, fontVariantNumeric: 'tabular-nums' }}>
                                            {reading.value}
                                        </TableCell>
                                        <TableCell sx={cellSx}>
                                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0, sm: 1.4 }} alignItems="flex-start">
                                                <Link component="button" type="button" onClick={() => edit(reading)} disabled={busy || loading}>Edit</Link>
                                                <Link component="button" type="button" color="error.main"
                                                    onClick={() => remove(reading)} disabled={busy || loading}>Delete</Link>
                                            </Stack>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {!readings.length && (
                                    <TableRow>
                                        <TableCell colSpan={4} sx={{ pt: 2, color: 'text.secondary' }}>
                                            {loading ? (
                                                <Typography role="status">Loading readings…</Typography>
                                            ) : !listError && (page === 1
                                                ? 'Your readings will appear here once you add one.'
                                                : 'There are no readings on this page.')}
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                    <Stack role="navigation" aria-label="Reading pages" direction="row" useFlexGap flexWrap="wrap"
                        alignItems="center" justifyContent="space-between" gap={1}
                        sx={{ borderTop: 1, borderColor: 'divider', pt: 1.5, mt: 1, flexShrink: 0 }}>
                        <TextField id="reading-page-size" label="Rows per page" select size="small" value={limit}
                            onChange={(event) => setPagination({ page: 1, limit: Number(event.target.value) })}
                            sx={{ minWidth: 120 }}>
                            {pageSizes.map((size) => <MenuItem key={size} value={size}>{size}</MenuItem>)}
                        </TextField>
                        <Stack direction="row" spacing={1} alignItems="center">
                            <Button variant="outlined" size="small" sx={pageButtonSx} aria-disabled={cannotGoBack}
                                onClick={() => { if (!cannotGoBack) setPage(page - 1); }}>
                                Previous
                            </Button>
                            <Typography color="text.secondary" variant="body2" aria-live="polite">Page {page}</Typography>
                            <Button variant="outlined" size="small" sx={pageButtonSx} aria-disabled={cannotGoNext}
                                onClick={() => { if (!cannotGoNext) setPage(page + 1); }}>
                                Next
                            </Button>
                        </Stack>
                    </Stack>
                </Paper>
            </Box>
        </Box>
    );
}
