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
    tagTypes: ['Auth', 'Readings', 'Reports', 'PatientDoctor'],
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
            query: ({ page, limit }) => ({ url: '/readings', params: { page, limit } }),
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
        getDoctorPatients: builder.query({
            query: () => '/doctor/patients'
        }),
        getReports: builder.query({
            query: ({ date, patientId }) => ({
                url: patientId ? `/doctor/patients/${patientId}/reports` : '/reports',
                params: { date }
            }),
            providesTags: ['Reports']
        }),
        getTrend: builder.query({
            query: ({ from, to, patientId }) => ({
                url: patientId ? `/doctor/patients/${patientId}/reports/trend` : '/reports/trend',
                params: { from, to }
            }),
            providesTags: ['Reports']
        })
    })
});

const patientDoctorApi = api.injectEndpoints({
    endpoints: (builder) => ({
        getPatientDoctor: builder.query({
            query: () => '/patient/doctor',
            providesTags: ['PatientDoctor']
        }),
        connectDoctor: builder.mutation({
            query: (email) => ({ url: '/patient/doctor', method: 'POST', body: { email } }),
            invalidatesTags: (result, error) => error ? [] : ['PatientDoctor']
        }),
        disconnectDoctor: builder.mutation({
            query: (id) => ({ url: `/patient/doctor/${id}`, method: 'DELETE' }),
            invalidatesTags: (result, error) => error ? [] : ['PatientDoctor']
        })
    })
});

export const { useGetPatientDoctorQuery, useConnectDoctorMutation, useDisconnectDoctorMutation } = patientDoctorApi;
export const { useLoginMutation, useSignupMutation, useLogoutMutation, useAuthCheckQuery } = authApi;
export const { useGetReadingsQuery, useAddReadingMutation, useUpdateReadingMutation, useDeleteReadingMutation } = readingsApi;
export const { useGetDoctorPatientsQuery, useGetReportsQuery, useGetTrendQuery } = reportsApi;
