import { Router } from 'express';
import { createReading, deleteReading, listReadings, updateReading } from '../db/readings.js';

const slots = {
    morning: 'Morning (fasting)',
    after_breakfast: 'After breakfast',
    after_lunch: 'After lunch',
    after_dinner: 'After dinner'
};

function getPositiveInteger(value) {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
        return NaN;
    }

    const number = Number(value);
    return Number.isSafeInteger(number) ? number : NaN;
}

function createDateFormatter(timeZone) {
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

export function readingRoutes(db, timeZone) {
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

        res.json({ reading: savedReading });
    });

    router.delete('/:id', async (req, res) => {
        const deleted = await deleteReading(db, req.user.id, req.readingId);

        if (!deleted) {
            return res.status(404).json({ message: 'Reading not found.' });
        }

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
