import bcrypt from 'bcrypt';
import pg from 'pg';
import { createDateFormatter } from '../src/readings.js';
import { migrate } from './migrate.js';
import { createUser, findUserByEmail } from './users.js';

const { DATABASE_URL, APP_TIME_ZONE = 'Asia/Kolkata' } = process.env;
const email = 'demo@sweety.test';
const password = 'SweetyDemo2026!';
const slots = ['morning', 'after_breakfast', 'after_lunch', 'after_dinner'];
const samples = [
    [104, 132, 124, 139],
    [66, 121, 142, 129],
    [108, 134, 184, 146],
    [73, 127, 143, 128],
    [118, 176, 156, 133],
    [146, 141, 151, 234],
    [97, 118, 135, 124]
];

if (!DATABASE_URL) {
    throw new Error('Set DATABASE_URL before seeding the database.');
}

const today = createDateFormatter(APP_TIME_ZONE).format();
const date = new Date(`${today}T00:00:00Z`);
date.setUTCMonth(date.getUTCMonth() - 1, 1);

const readings = [];
for (let day = 0; date.toISOString().slice(0, 10) <= today; day += 1) {
    const readingDate = date.toISOString().slice(0, 10);
    if (day % 2 === 0 || readingDate === today) {
        const values = samples[Math.floor(day / 2) % samples.length];
        slots.forEach((slot, index) => {
            readings.push({ date: readingDate, slot, value: values[index] });
        });
    }
    date.setUTCDate(date.getUTCDate() + 1);
}

const db = new pg.Client({ connectionString: DATABASE_URL });

try {
    await db.connect();
    await migrate(db);
    await db.query('BEGIN');

    try {
        let user = await findUserByEmail(db, email);
        if (!user) {
            const hash = await bcrypt.hash(password, 12);
            user = await createUser(db, 'Demo Patient', email, hash) ?? await findUserByEmail(db, email);
        }

        if (user.role !== 'patient' || (user.password_hash && !await bcrypt.compare(password, user.password_hash))) {
            throw new Error('The demo email is already in use by a different account.');
        }

        const { rowCount } = await db.query(
            `INSERT INTO readings (user_id, reading_date, slot, value)
             SELECT $1, date, slot, value
             FROM jsonb_to_recordset($2) AS sample(date date, slot text, value smallint)
             ON CONFLICT (user_id, reading_date, slot) DO NOTHING`,
            [user.id, JSON.stringify(readings)]
        );

        await db.query('COMMIT');
        console.log(`Added ${rowCount} demo readings for ${email}.`);
    } catch (error) {
        await db.query('ROLLBACK');
        throw error;
    }
} finally {
    await db.end();
}
