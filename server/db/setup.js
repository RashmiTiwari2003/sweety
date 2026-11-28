import pg from "pg";
import { migrate } from "./migrate.js";

if (!process.env.DATABASE_URL) {
    throw new Error("Set DATABASE_URL before setting up the database.");
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

try {
    await client.connect();
    await migrate(client);
    console.log("Database migrations are up to date.");
} finally {
    await client.end();
}
