import { createClient } from 'redis';

const reportLifetime = 15 * 60;

function reportKey(userId) {
    return `sweety:reports:v1:${userId}`;
}

export function connectRedis(url) {
    if (!url) return;

    const redis = createClient({
        url,
        disableOfflineQueue: true,
        commandOptions: { timeout: 500, rejectInFlight: true }
    });

    redis.on('error', (error) => console.error('Redis:', error.message));
    redis.connect().catch((error) => console.error('Could not connect to Redis:', error.message));

    return redis;
}

export function createReportCache(db, redis) {
    async function get(userId, field, load) {
        if (!redis?.isReady) return load();

        const { rows: [user] } = await db.query('SELECT report_version FROM users WHERE id = $1', [userId]);
        if (!user) return load();

        const key = reportKey(userId);

        try {
            const cached = JSON.parse(await redis.hGet(key, field));
            if (cached?.version === user.report_version) return cached.report;
        } catch {}

        const report = await load();
        try {
            await redis.multi()
                .hSet(key, field, JSON.stringify({ version: user.report_version, report }))
                .expire(key, reportLifetime, 'NX')
                .exec();
        } catch {}

        return report;
    }

    async function clear(userId) {
        if (!redis?.isReady) return;

        try {
            await redis.del(reportKey(userId));
        } catch {}
    }

    return { get, clear };
}
