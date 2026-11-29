import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, IconButton, Paper, Stack, Typography } from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useGetTrendQuery } from './api.js';
import { formatReadingDate, getToday, slots } from './Readings.jsx';

const slotColors = {
    morning: '#17604b',
    after_breakfast: '#3d61a6',
    after_lunch: '#9b5800',
    after_dinner: '#944578'
};
const dayMs = 86400000;
const firstChartDate = '1900-01-01';
const tickFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const lowGuide = 70;
const fastingUpperGuide = 130;
const mealUpperGuide = 180;
const nearMargin = 5;
const flagColors = { outside: '#b42318', near: '#9a6200' };

function getReadingFlag(slot, value) {
    if (typeof value !== 'number') return null;

    if (value < lowGuide) {
        return { level: 'outside', label: 'Below 70' };
    }
    if (slot === 'morning' && value > fastingUpperGuide) {
        return { level: 'outside', label: 'Above fasting guide' };
    }
    if (slot !== 'morning' && value >= mealUpperGuide) {
        return { level: 'outside', label: 'At or above after-meal guide' };
    }
    if (value <= lowGuide + nearMargin) {
        return { level: 'near', label: 'Near low threshold' };
    }

    const upperGuide = slot === 'morning' ? fastingUpperGuide : mealUpperGuide;
    if (value >= upperGuide - nearMargin) {
        return { level: 'near', label: slot === 'morning' ? 'Near fasting upper guide' : 'Near after-meal guide' };
    }
    return null;
}

function ReadingDot({ cx, cy, payload, slot, highlight, active = false }) {
    const value = payload?.[slot];
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || typeof value !== 'number') return null;

    const flag = getReadingFlag(slot, value);
    const color = flag ? flagColors[flag.level] : slotColors[slot];
    const highlighted = Boolean(flag && (
        highlight?.level === flag.level || (highlight?.date === payload.date && highlight.slot === slot)
    ));
    const radius = highlighted ? 7 : flag ? 5 : 3;

    return (
        <g>
            {highlighted && <circle cx={cx} cy={cy} r={11} fill="none" stroke={color} strokeWidth={2} />}
            <circle cx={cx} cy={cy} r={active && !highlighted ? radius + 2 : radius} fill={flag ? color : '#fff'}
                stroke={flag ? '#fff' : color} strokeWidth={2} data-flag={flag?.level}
                data-highlighted={highlighted || undefined} />
        </g>
    );
}

function FlagSummary({ trend, onHover, onFocus }) {
    const flags = [...trend].reverse().flatMap((point) => Object.keys(slots).flatMap((slot) => {
        const value = point[slot];
        const flag = getReadingFlag(slot, value);
        return flag ? [{ date: point.date, slot, value, ...flag }] : [];
    }));

    const outside = flags.filter(({ level }) => level === 'outside').length;
    const near = flags.length - outside;

    function highlightProps(target) {
        return {
            tabIndex: 0,
            onMouseEnter: () => onHover(target),
            onMouseLeave: () => onHover(null),
            onFocus: () => onFocus(target),
            onBlur: () => onFocus(null)
        };
    }

    return (
        <Box sx={{ mt: 2 }}>
            <Typography variant="h2">Readings to review</Typography>
            <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1} sx={{ mt: 1.25 }}>
                <Chip variant="outlined" color="error" label={`${outside} outside reference`}
                    {...(outside ? highlightProps({ level: 'outside' }) : {})}
                    sx={{ '&:hover, &:focus-visible': { bgcolor: '#fff3f2' } }} />
                <Chip variant="outlined" label={`${near} near reference`}
                    {...(near ? highlightProps({ level: 'near' }) : {})}
                    sx={{ color: flagColors.near, borderColor: flagColors.near,
                        '&:hover, &:focus-visible': { bgcolor: '#fff7e8' } }} />
            </Stack>

            {flags.length ? (
                <Box component="ul" sx={{ maxHeight: 240, overflowY: 'auto', listStyle: 'none', p: 0, my: 1 }}>
                    {flags.map(({ date, slot, value, level, label }) => (
                        <Box component="li" key={`${date}-${slot}`} {...highlightProps({ date, slot })}
                            sx={{ px: 1, py: .9, borderBottom: 1, borderColor: 'divider',
                                '&:hover, &:focus-visible': { bgcolor: 'background.default' } }}>
                            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between"
                                spacing={{ xs: .25, sm: 1 }}>
                                <Typography variant="body2">{formatReadingDate(date)} · {slots[slot]}</Typography>
                                <Typography variant="body2" sx={{ color: flagColors[level], fontWeight: 700 }}>
                                    {value} mg/dl · {label}
                                </Typography>
                            </Stack>
                        </Box>
                    ))}
                </Box>
            ) : (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    No readings met the flag rules in this date range.
                </Typography>
            )}

            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                Red flags mark readings below 70 mg/dl, fasting readings above 130, or after-meal readings
                at 180 or higher. Amber marks readings within 5 mg/dl of a flagged boundary.
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: .75 }}>
                Personal targets vary. The after-meal guide applies 1–2 hours after a meal starts.
                Sweety records the slot, so check the actual timing when interpreting a meal flag.
            </Typography>
        </Box>
    );
}

function toTimestamp(date) {
    return Date.parse(`${date}T00:00:00Z`);
}

function TrendChart({ range, trend, highlight }) {
    const start = toTimestamp(range.from);
    const end = toTimestamp(range.to);
    const step = Math.max(1, Math.ceil((end - start) / dayMs / 6)) * dayMs;
    const ticks = [];

    for (let time = start; time < end; time += step) {
        ticks.push(time);
    }
    ticks.push(end);

    const domain = start === end ? [start - dayMs / 2, end + dayMs / 2] : [start, end];
    const data = trend.map((point) => ({ ...point, timestamp: toTimestamp(point.date) }));
    const series = Object.keys(slots).filter((slot) => trend.some((point) => point[slot] !== undefined));

    return (
        <Box sx={{ width: '100%', height: { xs: 280, sm: 320 }, mt: 2 }}>
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 8, right: 20, bottom: 4, left: 0 }}>
                    <CartesianGrid vertical={false} stroke="#dbe5df" strokeDasharray="3 3" />
                    <XAxis type="number" dataKey="timestamp" domain={domain} ticks={ticks}
                        tickFormatter={(time) => tickFormat.format(time)} minTickGap={14} />
                    <YAxis width={44} allowDecimals={false} />
                    <ReferenceLine y={lowGuide} stroke="#b78b89" strokeDasharray="5 4" />
                    {highlight?.date && (
                        <ReferenceLine x={toTimestamp(highlight.date)} stroke="#52665f" strokeDasharray="3 3" />
                    )}
                    <Tooltip
                        labelFormatter={(time) => formatReadingDate(new Date(time).toISOString().slice(0, 10))}
                        formatter={(value, label, item) => {
                            const flag = getReadingFlag(item.dataKey, value);
                            return [flag ? `${value} mg/dl · ${flag.label}` : `${value} mg/dl`, label];
                        }}
                    />
                    <Legend />
                    {series.map((slot) => (
                        <Line key={slot} dataKey={slot} name={slots[slot]} stroke={slotColors[slot]}
                            strokeWidth={2} dot={<ReadingDot slot={slot} highlight={highlight} />}
                            activeDot={<ReadingDot slot={slot} highlight={highlight} active />}
                            connectNulls isAnimationActive={false} />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        </Box>
    );
}

export default function ReportTrend({ onUnauthorized, patientId }) {
    const today = getToday();
    const [range, setRange] = useState(() => ({ from: `${today.slice(0, 7)}-01`, to: today }));
    const [periodDays, setPeriodDays] = useState(() => Number(today.slice(-2)));
    const [from, setFrom] = useState(() => dayjs(range.from));
    const [to, setTo] = useState(() => dayjs(range.to));
    const chartArea = useRef(null);
    const [chartMinHeight, setChartMinHeight] = useState(0);
    const [rangeError, setRangeError] = useState('');
    const [hoveredFlag, setHoveredFlag] = useState(null);
    const [focusedFlag, setFocusedFlag] = useState(null);
    const { data: chart, isFetching: loading, error: queryError, refetch } = useGetTrendQuery({ ...range, patientId }, { refetchOnMountOrArgChange: Boolean(patientId) });
    const error = rangeError || queryError?.data?.message;
    const canViewChart = queryError?.status !== 404 && queryError?.status !== 403;

    useEffect(() => {
        if (queryError?.status === 401) onUnauthorized();
    }, [queryError, onUnauthorized]);

    function applyRange(event) {
        event.preventDefault();

        if (!from?.isValid() || !to?.isValid()) {
            setRangeError('Enter valid From and To dates.');
            return;
        }

        const next = { from: from.format('YYYY-MM-DD'), to: to.format('YYYY-MM-DD') };

        if (next.from > next.to) {
            setRangeError('From date must be on or before the To date.');
            return;
        }

        if (next.to > today) {
            setRangeError('Date cannot be in the future.');
            return;
        }

        if (next.from < firstChartDate) {
            setRangeError('Choose dates from 1900 onwards.');
            return;
        }

        setPeriodDays((toTimestamp(next.to) - toTimestamp(next.from)) / dayMs + 1);
        showRange(next);
    }

    function showRange(next) {
        if (chartArea.current) {
            const top = chartArea.current.getBoundingClientRect().top;
            setChartMinHeight(Math.max(0, Math.ceil(window.innerHeight - top)));
        }

        setRangeError('');
        setHoveredFlag(null);
        setFocusedFlag(null);
        setFrom(dayjs(next.from));
        setTo(dayjs(next.to));
        if (next.from === range.from && next.to === range.to) {
            refetch();
        } else {
            setRange(next);
        }
    }

    function movePeriod(direction) {
        const start = toTimestamp(range.from);
        const end = toTimestamp(range.to);
        const windowMs = periodDays * dayMs;
        const nextStart = direction < 0 ? start - windowMs : end + dayMs;
        const nextEnd = direction < 0 ? start - dayMs : end + windowMs;

        showRange({
            from: new Date(Math.max(nextStart, toTimestamp(firstChartDate))).toISOString().slice(0, 10),
            to: new Date(Math.min(nextEnd, toTimestamp(today))).toISOString().slice(0, 10)
        });
    }

    return (
        <Paper variant="outlined" sx={{ mt: '1.25rem', minWidth: 0, p: 'clamp(1rem, 3vw, 1.65rem)' }}>
            <Typography variant="h2">Glucose trend</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>
                Glucose by time slot (mg/dl)
            </Typography>
            <Stack component="form" onSubmit={applyRange} direction={{ xs: 'column', sm: 'row' }}
                spacing={1.5} alignItems={{ xs: 'stretch', sm: 'flex-start' }} sx={{ mt: 2 }}>
                <DatePicker label="From" value={from} onChange={setFrom} format="DD MMM YYYY"
                    minDate={dayjs(firstChartDate)} maxDate={dayjs(today)} slotProps={{ textField: { size: 'small' } }} />
                <DatePicker label="To" value={to} onChange={setTo} format="DD MMM YYYY"
                    minDate={dayjs(firstChartDate)} maxDate={dayjs(today)} slotProps={{ textField: { size: 'small' } }} />
                <Button variant="outlined" type="submit" disabled={loading}>Apply</Button>
            </Stack>

            <Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 1.5 }}>
                <IconButton aria-label="Previous chart period" size="small" onClick={() => movePeriod(-1)}
                    disabled={range.from <= firstChartDate}>
                    <ChevronLeftIcon />
                </IconButton>
                <Typography variant="body2" color="text.secondary" aria-live="polite" sx={{ textAlign: 'center' }}>
                    {formatReadingDate(range.from)} – {formatReadingDate(range.to)}
                </Typography>
                <IconButton aria-label="Next chart period" size="small" onClick={() => movePeriod(1)}
                    disabled={range.to >= today}>
                    <ChevronRightIcon />
                </IconButton>
            </Stack>

            {error && <Alert severity="error" icon={false} sx={{ mt: 2 }}>{error}</Alert>}
            {canViewChart && chart && !loading && (chart.from !== range.from || chart.to !== range.to) && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Showing {formatReadingDate(chart.from)} – {formatReadingDate(chart.to)}.
                </Typography>
            )}

            <Box ref={chartArea} aria-busy={loading} sx={{
                position: 'relative',
                minHeight: { xs: Math.max(296, chartMinHeight), sm: Math.max(336, chartMinHeight) }
            }}>
                {loading && (
                    <Typography color="text.secondary" role="status"
                        sx={{ position: 'absolute', top: 8, right: 0, zIndex: 1, bgcolor: 'background.paper', px: 1 }}>
                        Loading chart…
                    </Typography>
                )}
                {canViewChart && chart?.trend.length > 0 ? (
                    <Box sx={{ opacity: loading ? .55 : 1 }}>
                        <TrendChart range={chart} trend={chart.trend} highlight={hoveredFlag ?? focusedFlag} />
                        <FlagSummary trend={chart.trend} onHover={setHoveredFlag} onFocus={setFocusedFlag} />
                    </Box>
                ) : chart && !loading && !error && (
                    <Typography color="text.secondary" sx={{ pt: 2 }}>No readings in this date range.</Typography>
                )}
            </Box>
        </Paper>
    );
}
