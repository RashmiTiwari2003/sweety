const apiUrl = import.meta.env.VITE_API_URL.replace(/\/+$/, '');

let refreshRequest;
let signingOut = false;

export async function signOut() {
    signingOut = true;

    try {
        await refreshRequest?.catch(() => {});
        await request('/auth/logout', { method: 'POST', auth: false });
    } finally {
        signingOut = false;
    }
}

function refreshAccess() {
    refreshRequest ??= fetch(`${apiUrl}/auth/refresh`, {
        method: 'POST',
        credentials: 'include'
    }).finally(() => {
        refreshRequest = undefined;
    });

    return refreshRequest;
}

export async function request(path, { method = 'GET', body, auth = true } = {}) {
    const options = { method, credentials: 'include' };

    if (body !== undefined) {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify(body);
    }

    let response;

    try {
        response = await fetch(`${apiUrl}${path}`, options);

        if (auth && !signingOut && response.status === 401 && (await refreshAccess()).ok) {
            response = await fetch(`${apiUrl}${path}`, options);
        }
    } catch {
        throw new Error('Could not reach Sweety. Please try again.');
    }

    const data = response.headers.get('content-type')?.includes('application/json')
        ? await response.json()
        : null;

    if (!response.ok) {
        const error = new Error(data?.message || 'Something went wrong. Please try again.');
        error.status = response.status;
        throw error;
    }

    return data;
}
