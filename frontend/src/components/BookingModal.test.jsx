import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '../App.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { server } from '../test/server.js';

function renderDashboard() {
  localStorage.setItem('auth_token', 'user-jwt');
  return render(
    <MemoryRouter
      initialEntries={['/']}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('Ticket booking modal flow', () => {
  it('disables Book for sold-out and started events, enforces stepper bounds, shows total, and refreshes seats', async () => {
    let availableSeats = 3;

    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({ id: 1, name: 'Alice', email: 'alice@example.com', role: 'user' })
      ),
      http.get('/api/events', () =>
        HttpResponse.json([
          {
            id: 10,
            event_code: 'LIVE-10',
            name: 'Jazz Evening',
            venue: 'Blue Note',
            category: 'concert',
            date_time: '2027-07-01T20:00:00Z',
            ticket_price: '50.00',
            seats_available: availableSeats,
          },
          {
            id: 11,
            event_code: 'SOLD-11',
            name: 'Sold Out Gala',
            venue: 'Opera House',
            category: 'theatre',
            date_time: '2027-07-02T20:00:00Z',
            ticket_price: '80.00',
            seats_available: 0,
          },
          {
            id: 12,
            event_code: 'PAST-12',
            name: 'Started Match',
            venue: 'Stadium',
            category: 'sports',
            date_time: '2020-01-01T10:00:00Z',
            ticket_price: '30.00',
            seats_available: 15,
          },
        ])
      ),
      http.post('/api/events/10/book', async ({ request }) => {
        const body = await request.json();
        availableSeats -= body.tickets;
        return HttpResponse.json(
          {
            id: 501,
            user_id: 1,
            event_id: 10,
            tickets: body.tickets,
            total_price: String(body.tickets * 50),
            booked_at: '2026-12-12T12:00:00Z',
            status: 'confirmed',
          },
          { status: 201 }
        );
      })
    );

    const user = userEvent.setup();
    renderDashboard();

    await waitFor(() => expect(screen.getByText('Jazz Evening')).toBeInTheDocument());

    expect(screen.getByRole('button', { name: /sold out/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /event started/i })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /book tickets/i }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText('$50.00', { selector: '[data-testid="booking-total"]' })).toBeInTheDocument();

    const decBtn = screen.getByRole('button', { name: /decrease tickets/i });
    const incBtn = screen.getByRole('button', { name: /increase tickets/i });
    expect(decBtn).toBeDisabled();

    await user.click(incBtn);
    await user.click(incBtn);
    expect(incBtn).toBeDisabled();
    expect(screen.getByText('$150.00', { selector: '[data-testid="booking-total"]' })).toBeInTheDocument();

    await user.click(decBtn);
    expect(screen.getByText('$100.00', { selector: '[data-testid="booking-total"]' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByText(/1 seats? left/i)).toBeInTheDocument());
  });

  it('displays server error message when booking fails', async () => {
    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({ id: 1, name: 'Alice', email: 'alice@example.com', role: 'user' })
      ),
      http.get('/api/events', () =>
        HttpResponse.json([
          {
            id: 20,
            event_code: 'ERR-20',
            name: 'Rock Fest',
            venue: 'Arena',
            category: 'concert',
            date_time: '2027-08-01T20:00:00Z',
            ticket_price: '40.00',
            seats_available: 5,
          },
        ])
      ),
      http.post('/api/events/20/book', () =>
        HttpResponse.json({ detail: 'Only 0 seats available' }, { status: 409 })
      )
    );

    const user = userEvent.setup();
    renderDashboard();

    await waitFor(() => expect(screen.getByText('Rock Fest')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /book tickets/i }));
    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(/only 0 seats available/i)
    );
  });
});
