import cors from "cors";
import express from "express";
import { createReportCache } from "./reportCache.js";
import { authRoutes, requireRole, requireUser } from "./auth.js";
import { doctorRoutes, readingRoutes, reportRoutes, patientDoctorRoutes } from "./readings.js";

export function createApp(db, {
    jwtSecret,
    secureCookies = false,
    timeZone = "Asia/Kolkata",
    clientOrigin = "http://localhost:5173",
    clientDirectory,
    doctorSignupCode,
    redis
} = {}) {
    if (typeof jwtSecret !== "string" || Buffer.byteLength(jwtSecret) < 32) {
        throw new Error("Set JWT_SECRET to a random value of at least 32 bytes.");
    }

    const app = express();
    const reportCache = createReportCache(db, redis);

    app.disable("x-powered-by");
    app.use("/api", cors({
        origin: new URL(clientOrigin).origin,
        credentials: true
    }));
    app.use(express.json({ limit: "16kb" }));

    app.use("/api", (request, response, next) => {
        response.set("Cache-Control", "no-store");
        next();
    });

    app.get("/api/health", async (request, response) => {
        await db.query("SELECT 1");
        response.json({ status: "ok" });
    });

    app.use("/api/auth", authRoutes(db, { jwtSecret, secureCookies, doctorSignupCode }));
    app.use("/api/readings", requireUser(db, jwtSecret), requireRole("patient"), readingRoutes(db, timeZone, reportCache));
    app.use("/api/reports", requireUser(db, jwtSecret), requireRole("patient"), reportRoutes(db, timeZone, reportCache));
    app.use("/api/patient", requireUser(db, jwtSecret), requireRole("patient"), patientDoctorRoutes(db));
    app.use("/api/doctor", requireUser(db, jwtSecret), requireRole("doctor"), doctorRoutes(db, timeZone, reportCache));

    if (clientDirectory) {
        app.use(express.static(clientDirectory));
    }

    app.use((request, response) => {
        response.status(404).json({ message: "Route not found." });
    });

    app.use((error, request, response, next) => {
        if (response.headersSent) {
            return next(error);
        }

        if (error.type === "entity.parse.failed") {
            return response.status(400).json({ message: "Request body must be valid JSON." });
        }

        if (error.type === "entity.too.large") {
            return response.status(413).json({ message: "Request body is too large." });
        }

        console.error(error);
        response.status(500).json({ message: "Something went wrong. Please try again." });
    });

    return app;
}
