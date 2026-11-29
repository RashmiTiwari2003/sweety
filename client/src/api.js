import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

const baseUrl = import.meta.env.VITE_API_URL.replace(/\/+$/, '');
const baseQuery = fetchBaseQuery({ baseUrl, credentials: 'include' });
const publicEndpoints = ['login', 'signup', 'logout'];
let refreshRequest;
let signingOut = false;

function refreshAccess() {
    refreshRequest ??= fetch(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        credentials: 'include'
    }).finally(() => {
        refreshRequest = undefined;
    });

    return refreshRequest;
}

const baseQueryWithReauth = async (args, api, extraOptions) => {
    if (api.endpoint === 'logout') {
        signingOut = true;
        await refreshRequest?.catch(() => {});
    }

    let result;

    try {
        result = await baseQuery(args, api, extraOptions);

        if (result.error?.status === 401 && !signingOut && !publicEndpoints.includes(api.endpoint)) {
            const refresh = await refreshAccess();
            if (refresh.ok && !signingOut) {
                result = await baseQuery(args, api, extraOptions);
            } else if (refresh.status >= 500) {
                result = { error: { status: refresh.status } };
            }
        }
    } catch {
        result = { error: { status: 'FETCH_ERROR' } };
    } finally {
        if (api.endpoint === 'logout') {
            signingOut = false;
        }
    }

    if (result.error) {
        const fallback = result.error.status === 'FETCH_ERROR'
            ? 'Could not reach Sweety. Please try again.'
            : 'Something went wrong. Please try again.';
        result.error = {
            ...result.error,
            data: { message: result.error.data?.message || fallback }
        };
    }

    return result;
};

export const api = createApi({
    reducerPath: 'api',
    tagTypes: ['Auth', 'Readings', 'Reports'],
    baseQuery: baseQueryWithReauth,
    endpoints: () => ({})
});

const authApi = api.injectEndpoints({
    endpoints: (builder) => ({
        login: builder.mutation({
            query: (body) => ({ url: '/auth/login', method: 'POST', body }),
            invalidatesTags: (result, error) => error ? [] : ['Auth']
        }),
        signup: builder.mutation({
            query: (body) => ({ url: '/auth/register', method: 'POST', body })
        }),
        logout: builder.mutation({
            query: () => ({ url: '/auth/logout', method: 'POST' })
        }),
        authCheck: builder.query({
            query: () => '/auth/me',
            providesTags: ['Auth']
        })
    })
});

const readingTags = (result, error) => error ? [] : ['Readings', 'Reports'];

const readingsApi = api.injectEndpoints({
    endpoints: (builder) => ({
        getReadings: builder.query({
            query: (page) => ({ url: '/readings', params: { page, limit: 20 } }),
            providesTags: ['Readings']
        }),
        addReading: builder.mutation({
            query: (body) => ({ url: '/readings', method: 'POST', body }),
            invalidatesTags: readingTags
        }),
        updateReading: builder.mutation({
            query: ({ id, body }) => ({ url: `/readings/${id}`, method: 'PUT', body }),
            invalidatesTags: readingTags
        }),
        deleteReading: builder.mutation({
            query: (id) => ({ url: `/readings/${id}`, method: 'DELETE' }),
            invalidatesTags: readingTags
        })
    })
});

const reportsApi = api.injectEndpoints({
    endpoints: (builder) => ({
        getReports: builder.query({
            query: (date) => ({ url: '/reports', params: { date } }),
            providesTags: ['Reports']
        }),
        getTrend: builder.query({
            query: (range) => ({ url: '/reports/trend', params: range }),
            providesTags: ['Reports']
        })
    })
});

export const { useLoginMutation, useSignupMutation, useLogoutMutation, useAuthCheckQuery } = authApi;
export const { useGetReadingsQuery, useAddReadingMutation, useUpdateReadingMutation, useDeleteReadingMutation } = readingsApi;
export const { useGetReportsQuery, useGetTrendQuery } = reportsApi;
