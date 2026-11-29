import { fileURLToPath } from "node:url";
import pg from "pg";
import { createApp } from "./app.js";
import { connectRedis } from "./reportCache.js";

const { APP_TIME_ZONE, CLIENT_ORIGIN, DATABASE_URL, DOCTOR_SIGNUP_CODE, JWT_SECRET, NODE_ENV, REDIS_URL, SERVE_CLIENT, PORT = "5000" } = process.env;

if (!DATABASE_URL) {
    throw new Error("Set DATABASE_URL before starting the server.");
}

const db = new pg.Pool({ connectionString: DATABASE_URL });
db.on("error", (error) => console.error(error));

const app = createApp(db, {
    redis: connectRedis(REDIS_URL),
    jwtSecret: JWT_SECRET,
    secureCookies: NODE_ENV === "production",
    timeZone: APP_TIME_ZONE,
    clientOrigin: CLIENT_ORIGIN,
    doctorSignupCode: DOCTOR_SIGNUP_CODE,
    clientDirectory: SERVE_CLIENT === "true" ? fileURLToPath(new URL("../../client/dist/", import.meta.url)) : undefined
});
app.listen(Number(PORT), () => {
    console.log(`Sweety API is listening on port ${PORT}.`);
});
