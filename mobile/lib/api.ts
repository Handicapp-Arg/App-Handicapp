import axios from 'axios';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as SecureStore from './secure-storage';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001/api';

let onAuthFailure: (() => void) | null = null;
export function setAuthFailureCallback(cb: () => void) { onAuthFailure = cb; }

/**
 * Desde dónde llega cada pedido (`ios/1.5.0`): el backend lo guarda en el
 * registro de auditoría junto con la IP.
 */
export const CLIENTE = `${Platform.OS}/${Constants.expoConfig?.version ?? ''}`;

const api = axios.create({ baseURL: API_URL, headers: { 'X-HandicApp-Cliente': CLIENTE } });


api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let isRefreshing = false;
let failedQueue: { resolve: (v: string) => void; reject: (e: unknown) => void }[] = [];

function processQueue(error: unknown, token: string | null) {
  failedQueue.forEach((p) => (error ? p.reject(error) : p.resolve(token!)));
  failedQueue = [];
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;

    if (error.response?.status !== 401 || original._retry) {
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then((token) => {
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      });
    }

    original._retry = true;
    isRefreshing = true;

    const refreshToken = await SecureStore.getItemAsync('refreshToken');
    if (!refreshToken) {
      isRefreshing = false;
      processQueue(error, null);
      return Promise.reject(error);
    }

    try {
      const { data } = await axios.post(`${API_URL}/auth/refresh`, { refreshToken });
      await SecureStore.setItemAsync('token', data.accessToken);
      await SecureStore.setItemAsync('refreshToken', data.refreshToken);
      processQueue(null, data.accessToken);
      original.headers.Authorization = `Bearer ${data.accessToken}`;
      return api(original);
    } catch (refreshError) {
      processQueue(refreshError, null);
      await SecureStore.deleteItemAsync('token');
      await SecureStore.deleteItemAsync('refreshToken');
      onAuthFailure?.();
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  },
);

export async function saveToken(token: string, refreshToken: string) {
  await Promise.all([
    SecureStore.setItemAsync('token', token),
    SecureStore.setItemAsync('refreshToken', refreshToken),
  ]);
}

export async function clearToken() {
  await Promise.all([
    SecureStore.deleteItemAsync('token'),
    SecureStore.deleteItemAsync('refreshToken'),
  ]);
}

export async function getToken() {
  return SecureStore.getItemAsync('token');
}

export default api;
