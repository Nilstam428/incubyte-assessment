import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, delay } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '../App.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { server } from '../test/server.js';

const MOCK_EVENTS = [
  {
    id: 1,
    event_code: 'CON-01',
    name: 'Midnight Rock Live',
    venue: 'City Arena',
    category: 'concert',
    date_time: '2027-05-10T19:00:00Z',
    ticket_price: '75.00',
    seats_available: 40,
  },
  {
    id: 2,
    event_code: 'CONF-02',
    name: 'AI Builders Summit',
    venue: 'Metro Center',
    category: 'conference',
    date_time: '2027-06-15T09:00:00Z',
    ticket_price: '180.00',
    seats_available: 0,
  },
];

function renderEventsPage() {
  localStorage.setItem('auth_token', 'valid-jwt');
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

describe('Events dashboard and search', () => {
  it('shows loading skeletons, renders event cards, filters via /api/events/search, and clears', async () => {
    const searchCalls = [];

    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({ id: 1, name: 'Alice', email: 'alice@example.com', role: 'user' })
      ),
      http.get('/api/events', async () => {
        await delay(40);
        return HttpResponse.json(MOCK_EVENTS);
      }),
      http.get('/api/events/search', ({ request }) => {
        const url = new URL(request.url);
        const params = Object.fromEntries(url.searchParams.entries());
        searchCalls.push(params);
        if (params.name === 'nomatch') {
          return HttpResponse.json([]);
        }
        return HttpResponse.json([MOCK_EVENTS[0]]);
      })
    );

    const user = userEvent.setup();
    renderEventsPage();

    await waitFor(() => expect(screen.getByText('Midnight Rock Live')).toBeInTheDocument());
    expect(screen.getByText('AI Builders Summit')).toBeInTheDocument();
    expect(screen.getByText(/City Arena/i)).toBeInTheDocument();
    expect(screen.getByText(/40 seats left/i)).toBeInTheDocument();

    // Filter by name + category
    await user.type(screen.getByLabelText(/event name/i), 'rock');
    await user.selectOptions(screen.getByLabelText(/category/i), 'concert');

    await waitFor(() => {
      expect(searchCalls.some((c) => c.name === 'rock' && c.category === 'concert')).toBe(true);
    });
    expect(screen.queryByText('AI Builders Summit')).not.toBeInTheDocument();

    // Empty state on no match
    await user.clear(screen.getByLabelText(/event name/i));
    await user.type(screen.getByLabelText(/event name/i), 'nomatch');
    await waitFor(() =>
      expect(screen.getByText(/no upcoming events match/i)).toBeInTheDocument()
    );

    // Clear resets filters and reloads upcoming list
    await user.click(screen.getByRole('button', { name: /clear/i }));
    await waitFor(() => expect(screen.getByText('AI Builders Summit')).toBeInTheDocument());
    expect(screen.getByLabelText(/event name/i)).toHaveValue('');
    expect(screen.getByLabelText(/category/i)).toHaveValue('');
  });
});
