import { readdir, readFile } from 'node:fs/promises';

const directory = new URL('migrations/', import.meta.url);

export async function migrate(client) {
    const files = (await readdir(directory))
        .filter((file) => /^\d{4}_[a-z_]+\.sql$/.test(file))
        .sort();

    await client.query('BEGIN');

    try {
        await client.query("SELECT pg_advisory_xact_lock(hashtext('sweety_migrations'))");
        await client.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                name text PRIMARY KEY,
                applied_at timestamptz NOT NULL DEFAULT now()
            )
        `);

        const { rows } = await client.query('SELECT name FROM schema_migrations');
        const applied = new Set(rows.map((row) => row.name));

        for (const file of files) {
            if (applied.has(file)) {
                continue;
            }

            const sql = await readFile(new URL(file, directory), 'utf8');
            await client.query(sql);
            await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        }

        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    }
}
