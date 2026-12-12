import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '../App.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { server } from '../test/server.js';

function renderAt(path, role = 'admin') {
  localStorage.setItem('auth_token', `${role}-jwt`);
  server.use(
    http.get('/api/auth/me', () =>
      HttpResponse.json({
        id: role === 'admin' ? 1 : 2,
        name: role === 'admin' ? 'Admin User' : 'Regular User',
        email: `${role}@example.com`,
        role,
      })
    )
  );
  return render(
    <MemoryRouter
      initialEntries={[path]}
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

describe('Admin event management UI', () => {
  it('hides Admin link and redirects non-admin users away from /admin', async () => {
    server.use(http.get('/api/events', () => HttpResponse.json([])));
    renderAt('/admin', 'user');

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /upcoming events/i })).toBeInTheDocument()
    );
    expect(screen.queryByRole('link', { name: /admin/i })).not.toBeInTheDocument();
  });

  it('supports create, duplicate-code error, edit, add-seats, and delete with confirmation', async () => {
    let events = [
      {
        id: 1,
        event_code: 'EVT-01',
        name: 'Opening Night',
        venue: 'Main Hall',
        category: 'concert',
        date_time: '2027-05-01T18:00:00Z',
        ticket_price: '50.00',
        seats_available: 30,
      },
    ];

    server.use(
      http.get('/api/events/search', () => HttpResponse.json(events)),
      http.post('/api/events', async ({ request }) => {
        const body = await request.json();
        if (events.some((e) => e.event_code === body.event_code)) {
          return HttpResponse.json(
            { detail: `Event code '${body.event_code}' already exists` },
            { status: 409 }
          );
        }
        const created = { id: 2, ...body };
        events = [...events, created];
        return HttpResponse.json(created, { status: 201 });
      }),
      http.put('/api/events/1', async ({ request }) => {
        const body = await request.json();
        events = events.map((e) => (e.id === 1 ? { ...e, ...body } : e));
        return HttpResponse.json(events[0]);
      }),
      http.post('/api/events/1/add-seats', async ({ request }) => {
        const body = await request.json();
        events = events.map((e) =>
          e.id === 1 ? { ...e, seats_available: e.seats_available + body.seats } : e
        );
        return HttpResponse.json(events[0]);
      }),
      http.delete('/api/events/2', () => {
        events = events.filter((e) => e.id !== 2);
        return new HttpResponse(null, { status: 204 });
      })
    );

    const user = userEvent.setup();
    renderAt('/admin', 'admin');

    await waitFor(() => expect(screen.getByText('Opening Night')).toBeInTheDocument());

    // Create event -> first trigger duplicate code 409, then change code and succeed
    await user.click(screen.getByRole('button', { name: /new event/i }));
    await user.type(screen.getByLabelText(/event code/i), 'EVT-01');
    await user.type(screen.getByLabelText(/event name/i), 'Tech Conf');
    await user.type(screen.getByLabelText(/venue/i), 'Expo Center');
    await user.selectOptions(screen.getByLabelText(/category/i), 'conference');
    await user.type(screen.getByLabelText(/date & time/i), '2027-06-10T10:00');
    await user.clear(screen.getByLabelText(/ticket price/i));
    await user.type(screen.getByLabelText(/ticket price/i), '120');
    await user.clear(screen.getByLabelText(/seats available/i));
    await user.type(screen.getByLabelText(/seats available/i), '100');
    await user.click(screen.getByRole('button', { name: /create event/i }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(/already exists/i)
    );

    await user.clear(screen.getByLabelText(/event code/i));
    await user.type(screen.getByLabelText(/event code/i), 'EVT-02');
    await user.click(screen.getByRole('button', { name: /create event/i }));

    await waitFor(() => expect(screen.getByText('Tech Conf')).toBeInTheDocument());

    // Edit Opening Night
    const editButtons = screen.getAllByRole('button', { name: /^edit$/i });
    await user.click(editButtons[0]);
    const nameInput = screen.getByLabelText(/event name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Opening Night Deluxe');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(screen.getByText('Opening Night Deluxe')).toBeInTheDocument());

    // Add seats to Opening Night
    const addSeatsButtons = screen.getAllByRole('button', { name: /add seats/i });
    await user.click(addSeatsButtons[0]);
    const seatsInput = screen.getByLabelText(/seats to add/i);
    await user.clear(seatsInput);
    await user.type(seatsInput, '20');
    await user.click(screen.getByRole('button', { name: /confirm add seats/i }));

    await waitFor(() => expect(screen.getByText('50')).toBeInTheDocument());

    // Delete Tech Conf with confirmation
    const deleteButtons = screen.getAllByRole('button', { name: /^delete$/i });
    await user.click(deleteButtons[1]);
    await user.click(screen.getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => expect(screen.queryByText('Tech Conf')).not.toBeInTheDocument());
  });
});
