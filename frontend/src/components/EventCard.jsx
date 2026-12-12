import { Calendar, MapPin, Users } from 'lucide-react';
import CategoryBadge from './CategoryBadge.jsx';
import { formatDateTime, formatPrice } from '../utils/format.js';

const ACCENT_STRIP = {
  concert: 'bg-purple-500',
  conference: 'bg-sky-500',
  sports: 'bg-amber-500',
  theatre: 'bg-rose-500',
};

export default function EventCard({ event, onBook }) {
  const isSoldOut = event.seats_available <= 0;
  const hasStarted = new Date(event.date_time).getTime() <= Date.now();
  const disabled = isSoldOut || hasStarted;
  const lowSeats = !isSoldOut && event.seats_available <= 10;

  const buttonLabel = isSoldOut ? 'Sold Out' : hasStarted ? 'Event Started' : 'Book Tickets';
  const stripColor = ACCENT_STRIP[event.category] || 'bg-indigo-500';

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
      <div className={`h-1.5 w-full ${stripColor}`} aria-hidden="true" />
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-start justify-between gap-2">
            <CategoryBadge category={event.category} />
            <span className="text-xs font-mono text-slate-400">{event.event_code}</span>
          </div>

          <h2 className="mt-3 text-lg font-bold text-slate-900 line-clamp-2 group-hover:text-indigo-700 transition-colors">
            {event.name}
          </h2>

          <dl className="mt-3 space-y-1.5 text-sm text-slate-600">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
              <dd className="truncate">{event.venue}</dd>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
              <dd>{formatDateTime(event.date_time)}</dd>
            </div>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 shrink-0 text-slate-400" />
              <dd
                className={
                  isSoldOut
                    ? 'font-semibold text-rose-600'
                    : lowSeats
                      ? 'font-semibold text-amber-700'
                      : ''
                }
              >
                {isSoldOut
                  ? 'Sold out (0 seats left)'
                  : `${event.seats_available} seat${event.seats_available === 1 ? '' : 's'} left`}
              </dd>
            </div>
          </dl>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
          <div>
            <span className="block text-xs text-slate-400">Ticket price</span>
            <span className="text-lg font-bold text-slate-900">
              {formatPrice(event.ticket_price)}
            </span>
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onBook?.(event)}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
          >
            {buttonLabel}
          </button>
        </div>
      </div>
    </article>
  );
}
