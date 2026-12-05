import axios from 'axios';
import { readEventStream } from './sse.js';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 45000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('lifeos_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const currentPath = window.location.pathname;
      if (!['/auth', '/'].includes(currentPath)) {
        localStorage.removeItem('lifeos_token');
      }
    }
    const message =
      error.response?.data?.error ||
      error.message ||
      'An unexpected network error occurred';
    return Promise.reject({
      message,
      status: error.response?.status,
      code: error.response?.data?.code,
      data: error.response?.data?.data,
      details: error.response?.data?.details,
    });
  }
);

export function getStreamUrl(runId) {
  const base = API_BASE_URL.replace(/\/$/, '');
  return `${base}/agent/runs/${encodeURIComponent(runId)}/stream`;
}

export async function streamAgentRun(runId, onEvent, signal) {
  const token = localStorage.getItem('lifeos_token') || '';
  const response = await fetch(getStreamUrl(runId), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal,
  });
  await readEventStream(response, onEvent);
}
