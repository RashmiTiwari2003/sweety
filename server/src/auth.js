import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcrypt';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { createUser, findUserByEmail, findUserById } from '../db/users.js';

const accessCookie = 'access_token';
const refreshCookie = 'refresh_token';
const accessLifetime = 24 * 60 * 60;
const refreshLifetime = 7 * 24 * 60 * 60;
const issuer = 'sweety';
const passwordCost = 12;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const unusedPasswordHash = await bcrypt.hash(randomBytes(32).toString('hex'), passwordCost);

function getTokenUserId(req, cookieName, jwtSecret, tokenType) {
    const prefix = `${cookieName}=`;
    const cookie = req.headers.cookie?.split(';').map((part) => part.trim())
        .find((part) => part.startsWith(prefix));

    if (!cookie) {
        return null;
    }

    try {
        const claims = jwt.verify(cookie.slice(prefix.length), jwtSecret, {
            algorithms: ['HS256'],
            issuer
        });
        const userId = Number(claims.sub);
        if (claims.type !== tokenType || !Number.isInteger(userId) || userId < 1 || userId > 2147483647) {
            return null;
        }

        return userId;
    } catch {
        return null;
    }
}

function setTokenCookie(res, cookieName, type, userId, lifetime, jwtSecret, cookieOptions) {
    const token = jwt.sign({ type }, jwtSecret, {
        subject: String(userId),
        jwtid: randomUUID(),
        algorithm: 'HS256',
        issuer,
        expiresIn: lifetime
    });

    res.cookie(cookieName, token, { ...cookieOptions, maxAge: lifetime * 1000 });
}

export function authRoutes(db, { jwtSecret, secureCookies, doctorSignupCode }) {
    const router = Router();
    const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: secureCookies };
    const refreshOptions = { ...cookieOptions, path: '/api/auth' };

    router.post('/register', async (req, res) => {
        const { name, email, password, doctorInviteCode } = req.body ?? {};
        const normalizedName = typeof name === 'string' ? name.trim() : '';
        const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

        if (!normalizedName || normalizedName.length > 100) {
            return res.status(400).json({ message: 'Enter a name of up to 100 characters.' });
        }

        if (!emailPattern.test(normalizedEmail) || normalizedEmail.length > 254) {
            return res.status(400).json({ message: 'Enter a valid email address.' });
        }

        if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
            return res.status(400).json({
                message: 'Use a password with at least 8 characters and at most 72 UTF-8 bytes.'
            });
        }

        let role = 'patient';

        if (doctorInviteCode !== undefined) {
            const supplied = typeof doctorInviteCode === 'string' ? Buffer.from(doctorInviteCode) : Buffer.alloc(0);
            const expected = Buffer.from(doctorSignupCode || '');

            if (!expected.length || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
                return res.status(403).json({ message: 'The doctor invite code is invalid.' });
            }

            role = 'doctor';
        }

        const hashedPassword = await bcrypt.hash(password, passwordCost);
        const user = await createUser(db, normalizedName, normalizedEmail, hashedPassword, role);

        if (!user) {
            return res.status(409).json({ message: 'An account already uses this email.' });
        }

        res.status(201).json({ user });
    });

    router.post('/login', async (req, res) => {
        const { email, password } = req.body ?? {};

        if (typeof email !== 'string' || typeof password !== 'string' || Buffer.byteLength(password) > 72) {
            return res.status(400).json({ message: 'Enter your email and password.' });
        }

        const user = await findUserByEmail(db, email.trim().toLowerCase());
        const isPasswordValid = await bcrypt.compare(password, user?.password_hash ?? unusedPasswordHash);

        if (!user || !isPasswordValid) {
            return res.status(401).json({ message: 'Email or password is incorrect.' });
        }

        setTokenCookie(res, accessCookie, 'access', user.id, accessLifetime, jwtSecret, cookieOptions);
        setTokenCookie(res, refreshCookie, 'refresh', user.id, refreshLifetime, jwtSecret, refreshOptions);
        res.status(200).json({
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    });

    router.get('/me', requireUser(db, jwtSecret), (req, res) => {
        res.json({ user: req.user });
    });

    router.post('/refresh', async (req, res) => {
        const userId = getTokenUserId(req, refreshCookie, jwtSecret, 'refresh');
        const user = userId && await findUserById(db, userId);

        if (!user) {
            return res.status(401).json({ message: 'Log in to continue.' });
        }

        setTokenCookie(res, accessCookie, 'access', user.id, accessLifetime, jwtSecret, cookieOptions);
        res.status(200).json({ detail: 'Access token refreshed' });
    });

    router.post('/logout', (req, res) => {
        res.clearCookie(accessCookie, cookieOptions);
        res.clearCookie(refreshCookie, refreshOptions);
        res.status(200).json({ detail: 'Logged out' });
    });

    return router;
}

export function requireUser(db, jwtSecret) {
    return async (req, res, next) => {
        const userId = getTokenUserId(req, accessCookie, jwtSecret, 'access');
        const user = userId && await findUserById(db, userId);

        if (!user) {
            return res.status(401).json({ message: 'Log in to continue.' });
        }

        req.user = user;
        next();
    };
}

export function requireRole(role) {
    return (req, res, next) => {
        if (req.user.role !== role) {
            return res.status(403).json({ message: 'This account does not have access to this page.' });
        }

        next();
    };
}
