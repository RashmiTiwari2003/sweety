import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { Provider } from 'react-redux';
import { createRoot } from 'react-dom/client';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import App from './App.jsx';
import { api } from './api.js';

const store = configureStore({
    reducer: { [api.reducerPath]: api.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware),
    devTools: false
});

setupListeners(store.dispatch);

const theme = createTheme({
    palette: {
        primary: { main: '#17604b', dark: '#104936' },
        background: { default: '#f4f7f5', paper: '#fff' },
        text: { primary: '#172c27', secondary: '#52665f' },
        divider: '#dbe5df'
    },
    typography: {
        fontFamily: "'Avenir Next', system-ui, sans-serif",
        h1: { fontWeight: 700, lineHeight: 1.12, letterSpacing: '-.04em' },
        h2: { fontSize: '1.25rem', fontWeight: 700, lineHeight: 1.3, letterSpacing: '-.02em' }
    },
    components: {
        MuiButton: {
            styleOverrides: {
                root: { minHeight: '2.6rem', padding: '.55rem .8rem', borderRadius: '.45rem', textTransform: 'none', fontSize: '1rem', fontWeight: 650 },
                outlined: { borderColor: '#b7c9c0' }
            },
            defaultProps: { disableElevation: true }
        },
        MuiLink: {
            styleOverrides: {
                root: { fontWeight: 650, textUnderlineOffset: '.2em' }
            }
        },
        MuiSelect: {
            defaultProps: { MenuProps: { disableScrollLock: true } }
        },
        MuiMenu: {
            styleOverrides: {
                paper: {
                    marginTop: '.3rem',
                    border: '1px solid #dbe5df',
                    borderRadius: '.65rem',
                    boxShadow: '0 8px 24px #172c271a'
                },
                list: { padding: '.25rem' }
            }
        },
        MuiMenuItem: {
            styleOverrides: {
                root: {
                    borderRadius: '.4rem',
                    minHeight: '2.5rem',
                    '&.Mui-selected, &.Mui-selected:hover': { backgroundColor: '#e7f3ed', color: '#17604b' }
                }
            }
        },
        MuiOutlinedInput: {
            styleOverrides: {
                root: { minHeight: '2.8rem', borderRadius: '.45rem', backgroundColor: '#fff' },
                input: { padding: '.55rem .7rem' },
                notchedOutline: { borderColor: '#b7c9c0' }
            }
        },
        MuiPaper: {
            styleOverrides: {
                outlined: { borderRadius: '1rem', boxShadow: '0 8px 24px #172c2708' }
            }
        }
    }
});

createRoot(document.getElementById('root')).render(
    <Provider store={store}>
        <ThemeProvider theme={theme}>
            <CssBaseline />
            <App />
        </ThemeProvider>
    </Provider>
);
