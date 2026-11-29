import { lazy, Suspense, useEffect, useState } from 'react';
import { Alert, Box, Button, Divider, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import dayjs from 'dayjs';
import { skipToken } from '@reduxjs/toolkit/query';
import { useGetDoctorPatientsQuery, useGetReportsQuery } from './api.js';
import { formatReadingDate, getToday, slots } from './Readings.jsx';

const ReportTrend = lazy(() => import('./ReportTrend.jsx'));

function ReportCard({ title, report, children }) {
    const start = formatReadingDate(report.startDate);
    const end = formatReadingDate(report.endDate);
    const dateRange = report.startDate === report.endDate ? start : `${start} – ${end}`;
    const stats = [
        ['Highest', report.highest],
        ['Lowest', report.lowest],
        ['Average', report.average?.toFixed(1)],
        ['Readings', report.count]
    ];

    return (
        <Paper variant="outlined" sx={{ minWidth: 0, p: 'clamp(1rem, 3vw, 1.65rem)' }}>
            <Typography variant="h2">{title}</Typography>
            <Typography color="text.secondary" sx={{ mt: .5 }}>{dateRange}</Typography>

            {report.count > 0 ? (
                <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2, my: 2 }}>
                    {stats.map(([label, value]) => (
                        <Box key={label}>
                            <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
                            <Typography component="dd" sx={{ m: 0, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                                {value}{label !== 'Readings' && ' mg/dl'}
                            </Typography>
                        </Box>
                    ))}
                </Box>
            ) : (
                <Typography color="text.secondary" sx={{ mt: 2, p: 1.5, bgcolor: 'background.default', borderRadius: '.55rem' }}>
                    No readings in this period yet.
                </Typography>
            )}

            {children}
        </Paper>
    );
}

export default function Reports({ onUnauthorized, isDoctor = false }) {
    const [date, setDate] = useState(getToday);
    const [patientId, setPatientId] = useState('');
    const [dateError, setDateError] = useState(null);
    const today = getToday();
    const { data: assigned, isLoading: loadingPatients, error: patientError } = useGetDoctorPatientsQuery(undefined, {
        skip: !isDoctor,
        refetchOnFocus: true,
        refetchOnMountOrArgChange: true
    });
    const patients = assigned?.patients ?? [];
    const selectedPatient = patients.find((patient) => String(patient.id) === patientId);
    const canViewReports = !isDoctor || Boolean(selectedPatient);
    const { currentData: reports, isFetching: loading, error } = useGetReportsQuery(
        date && canViewReports ? { date, patientId: selectedPatient?.id } : skipToken,
        { refetchOnMountOrArgChange: isDoctor }
    );

    useEffect(() => {
        if (error?.status === 401 || patientError?.status === 401) onUnauthorized();
    }, [error, patientError, onUnauthorized]);

    return (
        <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 2, mb: '1.65rem' }}>
                <Typography variant="h1" sx={{ fontSize: 'clamp(1.85rem, 4vw, 2.65rem)' }}>
                    {isDoctor ? 'Patient reports' : 'Glucose reports'}
                </Typography>
                <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ maxWidth: '100%' }}>
                    <DatePicker
                        label="Report date"
                        disabled={!canViewReports}
                        format="DD MMM YYYY"
                        value={date ? dayjs(date) : null}
                        maxDate={dayjs(today)}
                        onChange={(value, context) => {
                            if (!context.validationError) {
                                setDate(value?.format('YYYY-MM-DD') ?? '');
                            }
                        }}
                        onError={setDateError}
                        slotProps={{ textField: {
                            size: 'small',
                            helperText: dateError === 'maxDate' ? 'Date cannot be in the future.' : dateError ? 'Enter a valid date.' : undefined
                        } }}
                    />
                    <Button variant="outlined" onClick={() => setDate(today)} disabled={!canViewReports || date === today}>Today</Button>
                </Stack>
            </Box>

            {isDoctor && (
                <Stack spacing={1.5} sx={{ mb: 2, maxWidth: '24rem' }}>
                    {loadingPatients && <Typography color="text.secondary" role="status">Loading patients…</Typography>}
                    {patientError && <Alert icon={false} severity="error">{patientError.data?.message}</Alert>}
                    {assigned && !patients.length && <Typography color="text.secondary">No patients have been assigned to you yet.</Typography>}
                    {patients.length > 0 && (
                        <TextField id="report-patient" select label="Patient" value={patientId}
                            onChange={(event) => setPatientId(event.target.value)} size="small"
                            slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
                            <MenuItem value="">Choose a patient</MenuItem>
                            {patients.map((patient) => <MenuItem key={patient.id} value={String(patient.id)}>{patient.name}</MenuItem>)}
                        </TextField>
                    )}
                </Stack>
            )}
            {loading && <Typography color="text.secondary" role="status">Loading reports…</Typography>}
            {canViewReports && !date && <Typography color="text.secondary">Choose a date to view your reports.</Typography>}
            {error && <Alert icon={false} severity="error">{error.data?.message}</Alert>}

            {reports && !dateError && !error && (
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(3, minmax(0, 1fr))' }, gap: '1.25rem', alignItems: 'start' }}>
                    <ReportCard title="Daily" report={reports.daily}>
                        {reports.daily.readings.length > 0 && (
                            <>
                                <Divider sx={{ my: 2 }} />
                                <Stack component="ul" spacing={1} sx={{ p: 0, m: 0, listStyle: 'none' }}>
                                    {reports.daily.readings.map((reading) => (
                                        <Box component="li" key={reading.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                                            <Typography>{slots[reading.slot]}</Typography>
                                            <Typography sx={{ fontWeight: 650 }}>{reading.value} mg/dl</Typography>
                                        </Box>
                                    ))}
                                </Stack>
                            </>
                        )}
                    </ReportCard>
                    <ReportCard title="Month-to-date" report={reports.monthToDate} />
                    <ReportCard title="Monthly" report={reports.monthly} />
                </Box>
            )}
            {canViewReports && (
                <Suspense fallback={<Typography color="text.secondary" role="status" sx={{ mt: 2 }}>Loading chart…</Typography>}>
                    <ReportTrend key={selectedPatient?.id ?? 'self'} onUnauthorized={onUnauthorized} patientId={selectedPatient?.id} />
                </Suspense>
            )}
        </LocalizationProvider>
    );
}
