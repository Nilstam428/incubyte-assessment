import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { apiRequest } from '../api/client.js';
import { AuthProvider, useAuth } from './AuthContext.jsx';
import { server } from '../test/server.js';

function AuthTestHarness() {
  const { user, token, isAuthenticated, isAdmin, loading, login, logout } = useAuth();

  const triggerProtectedCall = async () => {
    try {
      await apiRequest('/api/events');
    } catch {
      // handled by auth unauthorized interceptor
    }
  };

  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="authed">{String(isAuthenticated)}</span>
      <span data-testid="admin">{String(isAdmin)}</span>
      <span data-testid="token">{token || 'none'}</span>
      <span data-testid="email">{user?.email || 'guest'}</span>
      <button onClick={() => login('alice@example.com', 'Password123!')}>Login</button>
      <button onClick={logout}>Logout</button>
      <button onClick={triggerProtectedCall}>Call Protected</button>
    </div>
  );
}

describe('API client and AuthContext', () => {
  it('attaches bearer token to requests, updates storage on login/logout, and logs out on 401', async () => {
    const capturedAuthHeaders = [];

    server.use(
      http.post('/api/auth/login', async () => {
        return HttpResponse.json({ access_token: 'jwt-token-123', token_type: 'bearer' });
      }),
      http.get('/api/auth/me', ({ request }) => {
        capturedAuthHeaders.push(request.headers.get('authorization'));
        return HttpResponse.json({
          id: 1,
          name: 'Alice',
          email: 'alice@example.com',
          role: 'user',
          created_at: '2026-12-12T00:00:00Z',
        });
      }),
      http.get('/api/events', ({ request }) => {
        capturedAuthHeaders.push(request.headers.get('authorization'));
        return HttpResponse.json({ detail: 'Invalid or expired token' }, { status: 401 });
      })
    );

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <AuthTestHarness />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'));
    expect(screen.getByTestId('authed')).toHaveTextContent('false');

    await user.click(screen.getByRole('button', { name: 'Login' }));

    await waitFor(() => expect(screen.getByTestId('authed')).toHaveTextContent('true'));
    expect(screen.getByTestId('email')).toHaveTextContent('alice@example.com');
    expect(screen.getByTestId('admin')).toHaveTextContent('false');
    expect(screen.getByTestId('token')).toHaveTextContent('jwt-token-123');
    expect(localStorage.getItem('auth_token')).toBe('jwt-token-123');
    expect(capturedAuthHeaders[0]).toBe('Bearer jwt-token-123');

    // A 401 response from a protected endpoint triggers automatic logout
    await user.click(screen.getByRole('button', { name: 'Call Protected' }));
    await waitFor(() => expect(screen.getByTestId('authed')).toHaveTextContent('false'));
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(capturedAuthHeaders[1]).toBe('Bearer jwt-token-123');

    // Explicit logout also clears state and storage
    await user.click(screen.getByRole('button', { name: 'Login' }));
    await waitFor(() => expect(screen.getByTestId('authed')).toHaveTextContent('true'));
    await user.click(screen.getByRole('button', { name: 'Logout' }));
    expect(screen.getByTestId('authed')).toHaveTextContent('false');
    expect(localStorage.getItem('auth_token')).toBeNull();
  });
});
