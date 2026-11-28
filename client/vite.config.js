import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const envFile = new URL('../.env', import.meta.url);
const env = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {};
const port = process.env.PORT || env.PORT || 5000;
const clientOrigin = process.env.CLIENT_ORIGIN || env.CLIENT_ORIGIN || 'http://localhost:5173';
const apiUrl = process.env.VITE_API_URL || env.VITE_API_URL || `http://localhost:${port}/api`;
const timeZone = process.env.APP_TIME_ZONE || env.APP_TIME_ZONE || 'Asia/Kolkata';

export default defineConfig({
    root: fileURLToPath(new URL('.', import.meta.url)),
    plugins: [react()],
    define: {
        'import.meta.env.VITE_API_URL': JSON.stringify(apiUrl),
        __APP_TIME_ZONE__: JSON.stringify(timeZone)
    },
    server: {
        port: Number(new URL(clientOrigin).port || 5173),
        strictPort: true
    }
});
