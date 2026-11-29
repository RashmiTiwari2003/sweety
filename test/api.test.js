import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import bcrypt from 'bcrypt';
import pg from 'pg';
import { createClient } from 'redis';
import { migrate } from '../server/db/migrate.js';
import { createApp } from '../server/src/app.js';

const databaseUrl = process.env.TEST_DATABASE_URL;
const redisUrl = process.env.TEST_REDIS_URL;
const jwtSecret = randomBytes(32).toString('hex');
const schema = `sweety_test_${randomBytes(8).toString('hex')}`;
const password = 'test-password-123';
const doctorSignupCode = 'test-doctor-invite';
let admin;
let db;
let server;
let baseUrl;

before(async () => {
    assert.ok(databaseUrl, 'Set TEST_DATABASE_URL to a PostgreSQL test database.');
    admin = new pg.Pool({ connectionString: databaseUrl });
    await admin.query(`CREATE SCHEMA ${schema}`);
    db = new pg.Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}` });

    const client = await db.connect();
    try {
        await migrate(client);
    } finally {
        client.release();
    }

    server = createApp(db, { jwtSecret, doctorSignupCode }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    await db?.end();
    if (admin) {
        try {
            await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        } finally {
            await admin.end();
        }
    }
});

function request(path, { method = 'GET', body, cookie } = {}, url = baseUrl) {
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    return fetch(url + path, { method, headers, body: JSON.stringify(body) });
}

async function createAccount(email, extra = {}) {
    const registered = await request('/auth/register', {
        method: 'POST', body: { name: 'Test User', email, password, ...extra }
    });
    assert.equal(registered.status, 201);
    const { user } = await registered.json();
    const login = await request('/auth/login', { method: 'POST', body: { email, password } });
    assert.equal(login.status, 200);

    const access = login.headers.getSetCookie().find((header) => header.startsWith('access_token='));
    assert.match(access, /; HttpOnly/i);
    return { ...user, cookie: access.split(';')[0] };
}

test('registration hashes the password and only a signed-in user can fetch their account', async () => {
    const user = await createAccount('account@example.test');
    const { rows: [record] } = await db.query('SELECT password_hash FROM users WHERE id = $1', [user.id]);
    assert.equal(await bcrypt.compare(password, record.password_hash), true);

    const wrongLogin = await request('/auth/login', {
        method: 'POST', body: { email: user.email, password: 'wrong-password' }
    });
    assert.equal(wrongLogin.status, 401);
    assert.equal((await request('/auth/me')).status, 401);
    const response = await request('/auth/me', { cookie: user.cookie });
    assert.equal((await response.json()).user.email, user.email);
});

test('readings reject invalid values and duplicate slots, and stay private', async () => {
    const patient = await createAccount('readings@example.test');
    const { cookie } = patient;
    const other = await createAccount('other@example.test');
    const reading = { date: '2024-10-15', slot: 'morning', value: 110 };
    const add = (body) => request('/readings', { method: 'POST', cookie, body });

    for (const invalid of [{ value: null }, { value: 39 }, { value: 601 }, { value: 110.5 }, { date: '9999-12-31' }]) {
        assert.equal((await add({ ...reading, ...invalid })).status, 400);
    }

    const created = await add(reading);
    assert.equal(created.status, 201);
    const { reading: { id } } = await created.json();

    for (const slot of ['after_breakfast', 'after_lunch', 'after_dinner']) {
        assert.equal((await add({ ...reading, slot })).status, 201);
    }
    assert.equal((await add(reading)).status, 409);

    const page = await request('/readings?page=1&limit=2', { cookie });
    const { readings, pagination } = await page.json();
    assert.equal(readings.length, 2);
    assert.equal(pagination.hasNext, true);

    const otherList = await request('/readings', { cookie: other.cookie });
    assert.deepEqual((await otherList.json()).readings, []);
    const path = `/readings/${id}`;
    const body = { ...reading, value: 120 };
    assert.equal((await request(path, { method: 'PUT', cookie: other.cookie, body })).status, 404);
    assert.equal((await request(path, { method: 'DELETE', cookie: other.cookie })).status, 404);
    const updated = await request(path, { method: 'PUT', cookie, body });
    assert.equal((await updated.json()).reading.value, 120);

    const doctor = await createAccount('readings-doctor@example.test', { doctorInviteCode: doctorSignupCode });
    const connected = await request('/patient/doctor', {
        method: 'POST', cookie, body: { email: doctor.email }
    });
    assert.equal(connected.status, 200);
    const report = await request(`/doctor/patients/${patient.id}/reports?date=${reading.date}`, { cookie: doctor.cookie });
    assert.equal(report.status, 200);
    const { daily } = await report.json();
    assert.equal(daily.count, 4);
    assert.deepEqual(daily.readings.find((entry) => entry.id === id), { id, ...body });
    assert.equal((await request(path, { method: 'DELETE', cookie: doctor.cookie })).status, 403);
    assert.equal((await request(path, { method: 'DELETE', cookie })).status, 204);
});

test('reports use the selected day, month-to-date and full previous month', async () => {
    const { id, cookie } = await createAccount('reports@example.test');
    await db.query(
        `INSERT INTO readings (user_id, reading_date, slot, value)
         VALUES ($1, '2024-09-01', 'morning', 80),
                ($1, '2024-09-30', 'morning', 90),
                ($1, '2024-10-01', 'morning', 95),
                ($1, '2024-10-15', 'morning', 100),
                ($1, '2024-10-15', 'after_lunch', 105),
                ($1, '2024-10-15', 'after_dinner', 111),
                ($1, '2024-10-16', 'morning', 200)`, [id]
    );

    const response = await request('/reports?date=2024-10-15', { cookie });
    assert.equal(response.status, 200);
    const { daily, monthToDate, monthly } = await response.json();
    assert.deepEqual(
        [daily.startDate, daily.endDate, daily.lowest, daily.highest, daily.average, daily.count],
        ['2024-10-15', '2024-10-15', 100, 111, 105.3, 3]
    );
    assert.deepEqual(daily.readings.map(({ slot }) => slot), ['morning', 'after_lunch', 'after_dinner']);
    assert.deepEqual(
        [monthToDate.startDate, monthToDate.endDate, monthToDate.highest, monthToDate.count],
        ['2024-10-01', '2024-10-15', 111, 4]
    );
    assert.deepEqual(
        [monthly.startDate, monthly.endDate, monthly.average, monthly.count],
        ['2024-09-01', '2024-09-30', 85, 2]
    );
    const empty = await request('/reports?date=2024-08-01', { cookie });
    assert.equal((await empty.json()).daily.count, 0);
});

test('patients can connect one doctor and control who can view their reports', async () => {
    const patient = await createAccount('patient@example.test');
    const doctor = await createAccount('doctor@example.test', { doctorInviteCode: doctorSignupCode });
    const path = `/doctor/patients/${patient.id}/reports?date=2024-10-15`;
    assert.equal((await request(path, { cookie: doctor.cookie })).status, 404);

    const connection = await request('/patient/doctor', {
        method: 'POST', cookie: patient.cookie, body: { email: doctor.email }
    });
    assert.equal(connection.status, 200);
    assert.equal((await request(path, { cookie: doctor.cookie })).status, 200);
    assert.equal((await request('/readings', { cookie: doctor.cookie })).status, 403);

    const secondDoctor = await createAccount('second-doctor@example.test', { doctorInviteCode: doctorSignupCode });
    const conflict = await request('/patient/doctor', {
        method: 'POST', cookie: patient.cookie, body: { email: secondDoctor.email }
    });
    assert.equal(conflict.status, 409);
    assert.equal((await conflict.json()).message, 'Disconnect your current doctor before choosing another.');
    const current = await request('/patient/doctor', { cookie: patient.cookie });
    assert.equal((await current.json()).doctor.id, doctor.id);
    assert.equal((await request(path, { cookie: secondDoctor.cookie })).status, 404);

    const disconnected = await request(`/patient/doctor/${doctor.id}`, {
        method: 'DELETE', cookie: patient.cookie
    });
    assert.equal(disconnected.status, 204);
    assert.equal((await request(path, { cookie: doctor.cookie })).status, 404);
});

test('editing a reading clears the cached report in Redis', { skip: !redisUrl }, async (t) => {
    const { id: userId, cookie } = await createAccount('cache@example.test');
    const redis = createClient({ url: redisUrl, socket: { reconnectStrategy: false } });
    redis.on('error', (error) => console.error(error.message));
    const key = `sweety:reports:v1:${userId}`;
    let ownsCacheKey = false;

    t.after(async () => {
        try {
            if (ownsCacheKey && redis.isReady) await redis.del(key);
        } finally {
            if (redis.isOpen) await redis.close();
        }
    });
    await redis.connect();
    assert.equal(await redis.exists(key), 0, 'Use a separate Redis database for tests.');
    ownsCacheKey = true;

    const cacheServer = createApp(db, { jwtSecret, redis }).listen(0, '127.0.0.1');
    await once(cacheServer, 'listening');
    t.after(() => new Promise((resolve) => cacheServer.close(resolve)));
    const url = `http://127.0.0.1:${cacheServer.address().port}/api`;
    const reading = { date: '2024-10-15', slot: 'morning', value: 110 };
    const created = await request('/readings', { method: 'POST', cookie, body: reading }, url);
    assert.equal(created.status, 201);
    const { reading: { id } } = await created.json();

    const reportPath = `/reports?date=${reading.date}`;
    const report = await request(reportPath, { cookie }, url);
    assert.equal((await report.json()).daily.highest, 110);
    const field = `summary:${reading.date}`;
    assert.equal(JSON.parse(await redis.hGet(key, field)).report.daily.highest, 110);

    const edited = await request(`/readings/${id}`, {
        method: 'PUT', cookie, body: { ...reading, value: 140 }
    }, url);
    assert.equal(edited.status, 200);
    assert.equal(await redis.exists(key), 0);

    const fresh = await request(reportPath, { cookie }, url);
    assert.equal((await fresh.json()).daily.highest, 140);
    assert.equal(JSON.parse(await redis.hGet(key, field)).report.daily.highest, 140);
});
