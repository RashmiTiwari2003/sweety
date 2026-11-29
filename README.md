Sweety

A blood glucose tracker built with React, Express and PostgreSQL. You can add, edit or delete readings and see how they change over time. There are four slots each day: fasting, after breakfast, after lunch and after dinner.

Getting it running

    cp .env.example .env
    openssl rand -hex 32

Copy the output into JWT_SECRET in .env.

With Docker, run the command below and open http://localhost:8080. It starts PostgreSQL and Redis and applies the database migrations on startup.

    docker compose up --build

For local development, use Node.js 22.12 or newer and start PostgreSQL first. Set DATABASE_URL in .env if your connection differs from the default.

    npm ci
    createdb sweety
    npm run db:setup
    npm run dev:server

In a second terminal:

    npm run dev:client

Open http://localhost:5173. The API runs on port 5000. If you want Redis locally too, start Redis 7 or later and set REDIS_URL=redis://127.0.0.1:6379 in .env.

Demo data

For a local demo database, run:

    npm run db:seed

If the app is already running in Docker, use docker compose exec app npm run db:seed instead.

Sign in as demo@sweety.test with SweetyDemo2026!. The seed adds sample readings for this month and last month. Running it again leaves existing readings in place.

API routes

    GET /api/health

Auth

    POST /api/auth/register
    POST /api/auth/login
    GET /api/auth/me
    POST /api/auth/refresh
    POST /api/auth/logout

Register with name, email and password. Login sets cookies, so keep them when trying the other routes.

Readings

    GET /api/readings?page=1&limit=20
    POST /api/readings
    PUT /api/readings/:id
    DELETE /api/readings/:id

Send date, slot and value for POST and PUT. For example:

    {"date":"2026-10-15","slot":"after_lunch","value":120}

Values are whole numbers between 40 and 600 mg/dl. A slot can only be used once per day and future dates are blocked.

Reports

    GET /api/reports?date=2026-10-15
    GET /api/reports/trend?from=2026-10-01&to=2026-10-15

The reports use the date ranges from the Kenpath assignment. Daily uses the selected date. Month-to-date runs from the first of that month through the selected date. Monthly covers the full previous calendar month.

Doctor access

    GET /api/patient/doctor
    POST /api/patient/doctor
    DELETE /api/patient/doctor/:id
    GET /api/doctor/patients
    GET /api/doctor/patients/:patientId/reports
    GET /api/doctor/patients/:patientId/reports/trend

Set DOCTOR_SIGNUP_CODE to a secret of your choice in .env before starting the app. Open Create an account, fill in the usual details, check Create a doctor account and enter that secret in Doctor invite code. After creating the account, sign in as usual.

A patient can connect one doctor by email under My doctor or use Sweety on their own. The doctor can view reports for their assigned patients.

A quick check

Add two readings on the same day in different slots, such as 110 and 130. The daily report should show two readings and an average of 120.0. Try using one of those slots again to see the validation message, then edit a reading and check the new average.

Tests

Create a test database and point TEST_DATABASE_URL in .env at it. For example, TEST_DATABASE_URL=postgresql://localhost/sweety_test.

    createdb sweety_test
    npm test

The tests start their own API server and use a temporary PostgreSQL schema. They cover login and password hashing, reading validation and privacy, report date ranges, and doctor access.

To include the Redis test, set TEST_REDIS_URL to a separate Redis database, for example redis://127.0.0.1:6379/15. It checks that editing a reading clears the cached report.

Notes

Dates use APP_TIME_ZONE, which defaults to Asia/Kolkata. Redis keeps reports and chart data for up to five minutes. Adding, editing or deleting a reading clears that patient's cache.

With more time, I would use single-use doctor invites tied to a specific email address. Each invite would expire, and doctors would verify their email before activating their account.
I'd also send doctors a morning email with a summary of the previous day's readings for their assigned patients. I'd add separate alerts for readings above or below limits set by the doctor.
