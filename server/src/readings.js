import { Router } from 'express';
import {
    isAssignedPatient, listAssignedPatients, findPatientDoctor, connectDoctor, disconnectDoctor
} from '../db/users.js';
import { createReading, deleteReading, listReadings, listReadingsByDateRange, listReadingsForReports, updateReading } from '../db/readings.js';

const slots = {
    morning: 'Morning (fasting)',
    after_breakfast: 'After breakfast',
    after_lunch: 'After lunch',
    after_dinner: 'After dinner'
};
const slotOrder = Object.keys(slots);

function getPositiveInteger(value) {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
        return NaN;
    }

    const number = Number(value);
    return Number.isSafeInteger(number) ? number : NaN;
}

export function createDateFormatter(timeZone) {
    return new Intl.DateTimeFormat('sv-SE', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
}

function isValidDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
        return false;
    }

    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateReading(body, today) {
    const { date, slot, value } = body;

    if (value == null || (typeof value === 'string' && !value.trim())) {
        return 'Please enter a glucose value.';
    }

    if (!Number.isInteger(value) || value < 40 || value > 600) {
        return 'Value must be a whole number between 40 and 600 mg/dl.';
    }

    if (!isValidDate(date)) {
        return 'Enter a valid date in YYYY-MM-DD format.';
    }

    if (date > today) {
        return 'Date cannot be in the future.';
    }

    if (typeof slot !== 'string' || !Object.hasOwn(slots, slot)) {
        return 'Choose a valid time slot.';
    }

    return null;
}

export function readingRoutes(db, timeZone, reportCache) {
    const router = Router();
    const dateFormatter = createDateFormatter(timeZone);

    router.param('id', (req, res, next, id) => {
        const readingId = getPositiveInteger(id);
        if (!Number.isInteger(readingId) || readingId > 2147483647) {
            return res.status(400).json({ message: 'Invalid reading ID.' });
        }

        req.readingId = readingId;
        next();
    });

    router.get('/', async (req, res) => {
        const { page = '1', limit = '20' } = req.query;
        const pageNumber = getPositiveInteger(page);
        const pageSize = getPositiveInteger(limit);
        const offset = (pageNumber - 1) * pageSize;

        if (!Number.isSafeInteger(offset) || pageSize > 100) {
            return res.status(400).json({
                message: 'Use a positive page number and a limit between 1 and 100.'
            });
        }

        const readings = await listReadings(db, req.user.id, pageSize + 1, offset);

        res.json({
            readings: readings.slice(0, pageSize),
            pagination: {
                page: pageNumber,
                limit: pageSize,
                hasNext: readings.length > pageSize
            }
        });
    });

    router.post('/', async (req, res) => {
        const reading = req.body ?? {};
        const message = validateReading(reading, dateFormatter.format());

        if (message) {
            return res.status(400).json({ message });
        }

        const savedReading = await createReading(db, req.user.id, reading);
        await reportCache.clear(req.user.id);
        res.status(201).json({ reading: savedReading });
    });

    router.put('/:id', async (req, res) => {
        const reading = req.body ?? {};
        const message = validateReading(reading, dateFormatter.format());

        if (message) {
            return res.status(400).json({ message });
        }

        const savedReading = await updateReading(db, req.user.id, req.readingId, reading);

        if (!savedReading) {
            return res.status(404).json({ message: 'Reading not found.' });
        }

        await reportCache.clear(req.user.id);
        res.json({ reading: savedReading });
    });

    router.delete('/:id', async (req, res) => {
        const deleted = await deleteReading(db, req.user.id, req.readingId);

        if (!deleted) {
            return res.status(404).json({ message: 'Reading not found.' });
        }

        await reportCache.clear(req.user.id);
        res.status(204).end();
    });

    router.use((error, req, res, next) => {
        if (error.code !== '23505' || error.constraint !== 'readings_user_id_reading_date_slot_key') {
            return next(error);
        }

        const { slot } = req.body;
        const article = slot === 'morning' ? 'a' : 'an';
        res.status(409).json({
            message: `You already have ${article} ${slots[slot]} reading for this date.`
        });
    });

    return router;
}

function getSummary(readings, startDate, endDate) {
    const values = readings.map(({ value }) => value);
    const count = values.length;
    const total = values.reduce((sum, value) => sum + value, 0);

    return {
        startDate,
        endDate,
        highest: count ? Math.max(...values) : null,
        lowest: count ? Math.min(...values) : null,
        average: count ? Math.round(total * 10 / count) / 10 : null,
        count
    };
}

function getTrend(readings) {
    const trendByDate = new Map();

    for (const { date, slot, value } of readings) {
        const point = trendByDate.get(date) ?? { date };
        point[slot] = value;
        trendByDate.set(date, point);
    }

    return [...trendByDate.values()];
}

export async function getReports(db, userId, date) {
    const readings = await listReadingsForReports(db, userId, date);
    const monthStart = `${date.slice(0, 7)}-01`;
    const previousMonth = new Date(`${monthStart}T00:00:00Z`);
    previousMonth.setUTCDate(0);

    const previousEnd = previousMonth.toISOString().slice(0, 10);
    const previousStart = `${previousEnd.slice(0, 7)}-01`;
    const dailyReadings = readings
        .filter((reading) => reading.date === date)
        .sort((a, b) => slotOrder.indexOf(a.slot) - slotOrder.indexOf(b.slot));
    const monthToDate = readings.filter((reading) => reading.date >= monthStart);
    const monthly = readings.filter((reading) => reading.date < monthStart);

    return {
        daily: { ...getSummary(dailyReadings, date, date), readings: dailyReadings },
        monthToDate: getSummary(monthToDate, monthStart, date),
        monthly: getSummary(monthly, previousStart, previousEnd),
        trend: getTrend(monthToDate)
    };
}

export function reportRoutes(db, timeZone, reportCache) {
    const router = Router();
    const dateFormatter = createDateFormatter(timeZone);

    router.get('/', async (req, res) => {
        const today = dateFormatter.format();
        const { date = today } = req.query;

        if (!isValidDate(date)) {
            return res.status(400).json({ message: 'Enter a valid date in YYYY-MM-DD format.' });
        }

        if (date > today) {
            return res.status(400).json({ message: 'Date cannot be in the future.' });
        }

        const userId = req.reportUserId ?? req.user.id;
        const reports = await reportCache.get(userId, `summary:${date}`, () => getReports(db, userId, date));
        res.json(reports);
    });

    router.get('/trend', async (req, res) => {
        const { from, to } = req.query;

        if (!isValidDate(from) || !isValidDate(to)) {
            return res.status(400).json({ message: 'Enter valid From and To dates.' });
        }

        if (from > to) {
            return res.status(400).json({ message: 'From date must be on or before the To date.' });
        }

        if (to > dateFormatter.format()) {
            return res.status(400).json({ message: 'Date cannot be in the future.' });
        }

        const userId = req.reportUserId ?? req.user.id;
        const report = await reportCache.get(userId, `trend:${from}:${to}`, async () => {
            const readings = await listReadingsByDateRange(db, userId, from, to);
            return { from, to, trend: getTrend(readings) };
        });

        res.json(report);
    });

    return router;
}

export function doctorRoutes(db, timeZone, reportCache) {
    const router = Router();

    router.get('/patients', async (req, res) => {
        const patients = await listAssignedPatients(db, req.user.id);
        res.json({ patients });
    });

    router.use('/patients/:patientId/reports', async (req, res, next) => {
        const patientId = getPositiveInteger(req.params.patientId);

        if (!Number.isInteger(patientId) || patientId > 2147483647 || !await isAssignedPatient(db, req.user.id, patientId)) {
            return res.status(404).json({ message: 'Patient not found.' });
        }

        req.reportUserId = patientId;
        next();
    }, reportRoutes(db, timeZone, reportCache));

    return router;
}

export function patientDoctorRoutes(db) {
    const router = Router();

    router.get('/doctor', async (req, res) => {
        const doctor = await findPatientDoctor(db, req.user.id);
        res.json({ doctor: doctor ?? null });
    });

    router.post('/doctor', async (req, res) => {
        const { email } = req.body ?? {};
        const address = typeof email === 'string' ? email.trim().toLowerCase() : '';

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254) {
            return res.status(400).json({ message: 'Enter your doctor’s email address.' });
        }

        const result = await connectDoctor(db, req.user.id, address);
        if (!result) {
            return res.status(404).json({ message: 'No doctor account was found with this email.' });
        }

        const { connected, ...doctor } = result;
        if (!connected) {
            return res.status(409).json({ message: 'Disconnect your current doctor before choosing another.' });
        }

        res.json({ doctor });
    });

    router.delete('/doctor/:id', async (req, res) => {
        const id = getPositiveInteger(req.params.id);

        if (!Number.isInteger(id) || id > 2147483647) {
            return res.status(400).json({ message: 'Invalid doctor ID.' });
        }

        await disconnectDoctor(db, req.user.id, id);
        res.status(204).end();
    });

    return router;
}
