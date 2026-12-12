import { apiRequest } from './client.js';

export function loginApi(email, password) {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password },
    skipUnauthorizedHandler: true,
  });
}

export function registerApi(name, email, password) {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    body: { name, email, password },
    skipUnauthorizedHandler: true,
  });
}

export function getMeApi() {
  return apiRequest('/api/auth/me');
}
