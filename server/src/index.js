import pg from "pg";
import { createApp } from "./app.js";

const { DATABASE_URL, JWT_SECRET, NODE_ENV, PORT = "3000" } = process.env;

if (!DATABASE_URL) {
    throw new Error("Set DATABASE_URL before starting the server.");
}

const db = new pg.Pool({ connectionString: DATABASE_URL });
db.on("error", (error) => console.error(error));

const app = createApp(db, { jwtSecret: JWT_SECRET, secureCookies: NODE_ENV === "production" });
app.listen(Number(PORT), () => {
    console.log(`Sweety API is listening on port ${PORT}.`);
});
