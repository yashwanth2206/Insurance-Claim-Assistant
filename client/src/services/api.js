/**
 * Axios API client — centralised HTTP instance
 * All backend calls go through this file.
 */
import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:5000/api',
  timeout: 120000,
  headers: { 'Content-Type': 'application/json' },
});

// ── Response interceptor — normalise errors ──────────────────────────
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.message ||
      error.message ||
      'An unexpected error occurred.';
    return Promise.reject(new Error(message));
  }
);

export default api;
