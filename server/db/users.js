export async function findUserByEmail(db, email) {
    const { rows } = await db.query(
        'SELECT id, name, email, role, password_hash FROM users WHERE email = $1',
        [email]
    );

    return rows[0];
}

export async function createUser(db, name, email, hashedPassword, role = 'patient') {
    const { rows } = await db.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO NOTHING
         RETURNING id, name, email, role`,
        [name, email, hashedPassword, role]
    );

    return rows[0];
}

export async function findUserById(db, id) {
    const { rows } = await db.query(
        'SELECT id, name, email, role FROM users WHERE id = $1',
        [id]
    );

    return rows[0];
}

export async function listAssignedPatients(db, doctorId) {
    const { rows } = await db.query(
        `SELECT users.id, users.name
         FROM doctor_patients
         JOIN users ON users.id = doctor_patients.patient_id
         WHERE doctor_patients.doctor_id = $1 AND users.role = 'patient'
         ORDER BY users.name, users.id`,
        [doctorId]
    );
    return rows;
}

export async function isAssignedPatient(db, doctorId, patientId) {
    const { rowCount } = await db.query(
        `SELECT 1
         FROM doctor_patients
         JOIN users ON users.id = doctor_patients.patient_id
         WHERE doctor_patients.doctor_id = $1 AND users.id = $2 AND users.role = 'patient'`,
        [doctorId, patientId]
    );
    return rowCount > 0;
}

export async function findPatientDoctor(db, patientId) {
    const { rows } = await db.query(
        `SELECT users.id, users.name, users.email
         FROM doctor_patients
         JOIN users ON users.id = doctor_patients.doctor_id
         WHERE doctor_patients.patient_id = $1 AND users.role = 'doctor'`,
        [patientId]
    );
    return rows[0];
}

export async function connectDoctor(db, patientId, email) {
    const { rows } = await db.query(
        `WITH doctor AS (
             SELECT id, name, email FROM users WHERE email = $2 AND role = 'doctor'
         ), connection AS (
             INSERT INTO doctor_patients (patient_id, doctor_id)
             SELECT $1, id FROM doctor
             ON CONFLICT (patient_id) DO UPDATE SET doctor_id = EXCLUDED.doctor_id
             WHERE doctor_patients.doctor_id = EXCLUDED.doctor_id
             RETURNING doctor_id
         )
         SELECT doctor.id, doctor.name, doctor.email, connection.doctor_id IS NOT NULL AS connected
         FROM doctor LEFT JOIN connection ON connection.doctor_id = doctor.id`,
        [patientId, email]
    );
    return rows[0];
}

export async function disconnectDoctor(db, patientId, doctorId) {
    await db.query('DELETE FROM doctor_patients WHERE patient_id = $1 AND doctor_id = $2', [patientId, doctorId]);
}
