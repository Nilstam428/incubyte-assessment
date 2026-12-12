import { Calendar, MapPin, Users } from 'lucide-react';
import CategoryBadge from './CategoryBadge.jsx';
import { formatDateTime, formatPrice } from '../utils/format.js';

export default function EventCard({ event, onBook }) {
  const isSoldOut = event.seats_available <= 0;
  const hasStarted = new Date(event.date_time).getTime() <= Date.now();
  const disabled = isSoldOut || hasStarted;

  const buttonLabel = isSoldOut ? 'Sold Out' : hasStarted ? 'Event Started' : 'Book Tickets';

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div>
        <div className="flex items-start justify-between gap-2">
          <CategoryBadge category={event.category} />
          <span className="text-xs font-mono text-slate-400">{event.event_code}</span>
        </div>

        <h2 className="mt-3 text-lg font-bold text-slate-900 line-clamp-2">{event.name}</h2>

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
            <dd className={isSoldOut ? 'font-medium text-rose-600' : ''}>
              {isSoldOut ? 'Sold out (0 seats left)' : `${event.seats_available} seats left`}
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
    </article>
  );
}
