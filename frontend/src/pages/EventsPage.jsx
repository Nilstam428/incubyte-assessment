import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarX2, RotateCcw, Search } from 'lucide-react';
import { getUpcomingEventsApi, searchEventsApi } from '../api/events.js';
import BookingModal from '../components/BookingModal.jsx';
import EventCard from '../components/EventCard.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useDebounce } from '../hooks/useDebounce.js';

const INITIAL_FILTERS = {
  name: '',
  venue: '',
  category: '',
  date_from: '',
  date_to: '',
  price_min: '',
  price_max: '',
};

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre'];

function EventsSkeleton() {
  return (
    <div
      aria-label="Loading events"
      className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
    >
      {[1, 2, 3, 4].map((idx) => (
        <div
          key={idx}
          className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="h-5 w-20 rounded-full bg-slate-200" />
          <div className="mt-4 h-6 w-3/4 rounded bg-slate-200" />
          <div className="mt-4 space-y-2">
            <div className="h-4 w-2/3 rounded bg-slate-100" />
            <div className="h-4 w-1/2 rounded bg-slate-100" />
            <div className="h-4 w-1/3 rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function EventsPage() {
  const { addToast } = useToast();
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedEvent, setSelectedEvent] = useState(null);

  const debouncedFilters = useDebounce(filters, 200);

  const hasActiveFilters = useMemo(
    () => Object.values(debouncedFilters).some((val) => String(val).trim() !== ''),
    [debouncedFilters]
  );

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const data = hasActiveFilters
        ? await searchEventsApi(debouncedFilters)
        : await getUpcomingEventsApi();
      setEvents(data);
    } catch (err) {
      addToast(err.message || 'Failed to load events', 'error');
    } finally {
      setLoading(false);
    }
  }, [debouncedFilters, hasActiveFilters, addToast]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const handleFieldChange = (field) => (e) => {
    setFilters((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleClear = () => {
    setFilters(INITIAL_FILTERS);
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Upcoming Events</h1>
          <p className="text-sm text-slate-600">
            Browse live concerts, conferences, sports, and theatre shows.
          </p>
        </div>
        {!loading && (
          <span className="inline-flex items-center self-start rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm">
            {events.length} upcoming {events.length === 1 ? 'event' : 'events'}
          </span>
        )}
      </div>

      <section
        aria-label="Search and filter events"
        className="mb-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="filter-name" className="block text-xs font-semibold text-slate-600">
              Event name
            </label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                id="filter-name"
                type="text"
                value={filters.name}
                onChange={handleFieldChange('name')}
                placeholder="Search by name..."
                className="block w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="filter-venue" className="block text-xs font-semibold text-slate-600">
              Venue
            </label>
            <input
              id="filter-venue"
              type="text"
              value={filters.venue}
              onChange={handleFieldChange('venue')}
              placeholder="City Arena, Hall..."
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label htmlFor="filter-category" className="block text-xs font-semibold text-slate-600">
              Category
            </label>
            <select
              id="filter-category"
              value={filters.category}
              onChange={handleFieldChange('category')}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm capitalize focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="">All categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="filter-price-min"
                className="block text-xs font-semibold text-slate-600"
              >
                Min price
              </label>
              <input
                id="filter-price-min"
                type="number"
                min="0"
                step="0.01"
                value={filters.price_min}
                onChange={handleFieldChange('price_min')}
                placeholder="0"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div>
              <label
                htmlFor="filter-price-max"
                className="block text-xs font-semibold text-slate-600"
              >
                Max price
              </label>
              <input
                id="filter-price-max"
                type="number"
                min="0"
                step="0.01"
                value={filters.price_max}
                onChange={handleFieldChange('price_max')}
                placeholder="500"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="filter-date-from"
              className="block text-xs font-semibold text-slate-600"
            >
              From date
            </label>
            <input
              id="filter-date-from"
              type="date"
              value={filters.date_from}
              onChange={handleFieldChange('date_from')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label htmlFor="filter-date-to" className="block text-xs font-semibold text-slate-600">
              To date
            </label>
            <input
              id="filter-date-to"
              type="date"
              value={filters.date_to}
              onChange={handleFieldChange('date_to')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex items-end sm:col-span-2">
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <RotateCcw className="h-4 w-4" />
              Clear filters
            </button>
          </div>
        </div>
      </section>

      {loading ? (
        <EventsSkeleton />
      ) : events.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <CalendarX2 className="h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            No upcoming events match your search
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Try adjusting or clearing your filters to see more upcoming events.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {events.map((event) => (
            <EventCard key={event.id} event={event} onBook={setSelectedEvent} />
          ))}
        </div>
      )}

      {selectedEvent && (
        <BookingModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onSuccess={loadEvents}
        />
      )}
    </main>
  );
}
