import pg from "pg";
import { createApp } from "./app.js";

const { APP_TIME_ZONE, CLIENT_ORIGIN, DATABASE_URL, JWT_SECRET, NODE_ENV, PORT = "5000" } = process.env;

if (!DATABASE_URL) {
    throw new Error("Set DATABASE_URL before starting the server.");
}

const db = new pg.Pool({ connectionString: DATABASE_URL });
db.on("error", (error) => console.error(error));

const app = createApp(db, {
    jwtSecret: JWT_SECRET,
    secureCookies: NODE_ENV === "production",
    timeZone: APP_TIME_ZONE,
    clientOrigin: CLIENT_ORIGIN
});
app.listen(Number(PORT), () => {
    console.log(`Sweety API is listening on port ${PORT}.`);
});
