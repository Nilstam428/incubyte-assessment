import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '../App.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { server } from '../test/server.js';

function renderBookingsPage() {
  localStorage.setItem('auth_token', 'user-jwt');
  return render(
    <MemoryRouter
      initialEntries={['/bookings']}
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

describe('My Bookings page', () => {
  it('renders bookings, shows Cancel only for upcoming confirmed ones, confirms, and refreshes status', async () => {
    let bookingsState = [
      {
        id: 101,
        user_id: 1,
        event_id: 1,
        tickets: 2,
        total_price: '100.00',
        booked_at: '2026-12-12T10:00:00Z',
        status: 'confirmed',
        event: {
          id: 1,
          event_code: 'FUT-01',
          name: 'Future Symphony',
          venue: 'Grand Hall',
          category: 'concert',
          date_time: '2027-09-10T19:00:00Z',
          ticket_price: '50.00',
          seats_available: 20,
        },
      },
      {
        id: 102,
        user_id: 1,
        event_id: 2,
        tickets: 1,
        total_price: '40.00',
        booked_at: '2026-12-10T10:00:00Z',
        status: 'confirmed',
        event: {
          id: 2,
          event_code: 'PAST-02',
          name: 'Already Started Show',
          venue: 'Club B',
          category: 'theatre',
          date_time: '2020-01-01T19:00:00Z',
          ticket_price: '40.00',
          seats_available: 10,
        },
      },
      {
        id: 103,
        user_id: 1,
        event_id: 3,
        tickets: 3,
        total_price: '90.00',
        booked_at: '2026-12-09T10:00:00Z',
        status: 'cancelled',
        event: {
          id: 3,
          event_code: 'CANC-03',
          name: 'Cancelled Match',
          venue: 'Arena',
          category: 'sports',
          date_time: '2027-10-10T19:00:00Z',
          ticket_price: '30.00',
          seats_available: 50,
        },
      },
    ];

    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({ id: 1, name: 'Alice', email: 'alice@example.com', role: 'user' })
      ),
      http.get('/api/bookings/me', () => HttpResponse.json(bookingsState)),
      http.post('/api/bookings/101/cancel', () => {
        bookingsState = bookingsState.map((b) =>
          b.id === 101 ? { ...b, status: 'cancelled' } : b
        );
        return HttpResponse.json(bookingsState[0]);
      })
    );

    const user = userEvent.setup();
    renderBookingsPage();

    await waitFor(() => expect(screen.getByText('Future Symphony')).toBeInTheDocument());
    expect(screen.getByText('Already Started Show')).toBeInTheDocument();
    expect(screen.getByText('Cancelled Match')).toBeInTheDocument();

    // Only one Cancel button (for Future Symphony)
    const cancelButtons = screen.getAllByRole('button', { name: /cancel booking/i });
    expect(cancelButtons).toHaveLength(1);

    await user.click(cancelButtons[0]);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /confirm cancel/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument()
    );
    expect(screen.getAllByText(/cancelled/i).length).toBeGreaterThanOrEqual(2);
  });
});
