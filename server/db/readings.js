const readingFields = "id, to_char(reading_date, 'YYYY-MM-DD') AS date, slot, value";

export async function listReadings(db, userId, limit, offset) {
    const { rows } = await db.query(
        `SELECT ${readingFields}
         FROM readings
         WHERE user_id = $1
         ORDER BY reading_date DESC, id DESC
         LIMIT $2 OFFSET $3`,
        [userId, limit, offset]
    );

    return rows;
}

export async function createReading(db, userId, { date, slot, value }) {
    const { rows } = await db.query(
        `INSERT INTO readings (user_id, reading_date, slot, value)
         VALUES ($1, $2, $3, $4)
         RETURNING ${readingFields}`,
        [userId, date, slot, value]
    );

    return rows[0];
}

export async function updateReading(db, userId, id, { date, slot, value }) {
    const { rows } = await db.query(
        `UPDATE readings
         SET reading_date = $3, slot = $4, value = $5
         WHERE user_id = $1 AND id = $2
         RETURNING ${readingFields}`,
        [userId, id, date, slot, value]
    );

    return rows[0];
}

export async function deleteReading(db, userId, id) {
    const { rowCount } = await db.query(
        'DELETE FROM readings WHERE user_id = $1 AND id = $2',
        [userId, id]
    );

    return rowCount > 0;
}
