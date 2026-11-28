export async function findUserByEmail(db, email) {
    const { rows } = await db.query(
        'SELECT id, name, email, password_hash FROM users WHERE email = $1',
        [email]
    );

    return rows[0];
}

export async function createUser(db, name, email, hashedPassword) {
    const { rows } = await db.query(
        `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)
         ON CONFLICT (email) DO NOTHING
         RETURNING id, name, email`,
        [name, email, hashedPassword]
    );

    return rows[0];
}

export async function findUserById(db, id) {
    const { rows } = await db.query(
        'SELECT id, name, email FROM users WHERE id = $1',
        [id]
    );

    return rows[0];
}
