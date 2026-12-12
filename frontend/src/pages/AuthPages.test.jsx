import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '../App.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { server } from '../test/server.js';

function renderAt(initialEntries) {
  return render(
    <MemoryRouter
      initialEntries={initialEntries}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Auth pages and route guards', () => {
  it('redirects unauthenticated visits on protected and admin routes to /login', async () => {
    renderAt(['/']);
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument()
    );

    renderAt(['/admin']);
    await waitFor(() =>
      expect(screen.getAllByRole('heading', { name: /sign in/i }).length).toBeGreaterThan(0)
    );
  });

  it('redirects non-admin users visiting /admin back to /', async () => {
    localStorage.setItem('auth_token', 'user-jwt');
    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({
          id: 2,
          name: 'Regular User',
          email: 'user@example.com',
          role: 'user',
        })
      ),
      http.get('/api/events', () => HttpResponse.json([]))
    );

    renderAt(['/admin']);
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /upcoming events/i })).toBeInTheDocument()
    );
  });

  it('validates login form inline, displays server 401 errors, and redirects on success', async () => {
    server.use(
      http.post('/api/auth/login', async ({ request }) => {
        const body = await request.json();
        if (body.password === 'WrongPass') {
          return HttpResponse.json({ detail: 'Invalid email or password' }, { status: 401 });
        }
        return HttpResponse.json({ access_token: 'good-jwt', token_type: 'bearer' });
      }),
      http.get('/api/auth/me', () =>
        HttpResponse.json({
          id: 1,
          name: 'Alice',
          email: 'alice@example.com',
          role: 'user',
        })
      ),
      http.get('/api/events', () => HttpResponse.json([]))
    );

    const user = userEvent.setup();
    renderAt(['/login']);

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(screen.getByText(/valid email/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'WrongPass');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() =>
      expect(screen.getByText(/invalid email or password/i)).toBeInTheDocument()
    );

    await user.clear(screen.getByLabelText(/password/i));
    await user.type(screen.getByLabelText(/password/i), 'GoodPass123!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /upcoming events/i })).toBeInTheDocument()
    );
  });

  it('validates register form, displays 409 server error, and redirects to /login on success', async () => {
    server.use(
      http.post('/api/auth/register', async ({ request }) => {
        const body = await request.json();
        if (body.email === 'taken@example.com') {
          return HttpResponse.json({ detail: 'Email already registered' }, { status: 409 });
        }
        return HttpResponse.json(
          { id: 5, name: body.name, email: body.email, role: 'user' },
          { status: 201 }
        );
      })
    );

    const user = userEvent.setup();
    renderAt(['/register']);

    await user.type(screen.getByLabelText(/full name/i), '   ');
    await user.type(screen.getByLabelText(/email/i), 'bad');
    await user.type(screen.getByLabelText(/password/i), 'short');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(screen.getByText(/name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/valid email/i)).toBeInTheDocument();
    expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/full name/i));
    await user.type(screen.getByLabelText(/full name/i), 'Bob');
    await user.clear(screen.getByLabelText(/email/i));
    await user.type(screen.getByLabelText(/email/i), 'taken@example.com');
    await user.clear(screen.getByLabelText(/password/i));
    await user.type(screen.getByLabelText(/password/i), 'StrongPass123!');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() =>
      expect(screen.getByText(/email already registered/i)).toBeInTheDocument()
    );

    await user.clear(screen.getByLabelText(/email/i));
    await user.type(screen.getByLabelText(/email/i), 'bob@example.com');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument()
    );
  });
});
