import { Router } from "express";

function getPageNumber(value) {
    if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
        return NaN;
    }

    const number = Number(value);
    return Number.isSafeInteger(number) ? number : NaN;
}

export function readingRoutes(db) {
    const router = Router();

    router.get("/", async (request, response) => {
        const { page = "1", limit = "20" } = request.query;
        const pageNumber = getPageNumber(page);
        const pageSize = getPageNumber(limit);
        const offset = (pageNumber - 1) * pageSize;

        if (!Number.isSafeInteger(offset) || pageSize > 100) {
            return response.status(400).json({
                message: "Use a positive page number and a limit between 1 and 100."
            });
        }

        const { rows } = await db.query(
            `SELECT id, to_char(reading_date, 'YYYY-MM-DD') AS date, slot, value
             FROM readings
             WHERE user_id = $1
             ORDER BY reading_date DESC, id DESC
             LIMIT $2 OFFSET $3`,
            [request.user.id, pageSize + 1, offset]
        );

        response.json({
            readings: rows.slice(0, pageSize),
            pagination: {
                page: pageNumber,
                limit: pageSize,
                hasNext: rows.length > pageSize
            }
        });
    });

    return router;
}
