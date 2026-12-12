import { useEffect, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { bookEventApi } from '../api/events.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatDateTime, formatPrice } from '../utils/format.js';

export default function BookingModal({ event, onClose, onSuccess }) {
  const { addToast } = useToast();
  const [tickets, setTickets] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setTickets(1);
    setError('');
  }, [event]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!event) return null;

  const maxSeats = Math.max(1, event.seats_available);
  const total = Number(event.ticket_price) * tickets;

  const handleConfirm = async () => {
    setError('');
    setSubmitting(true);
    try {
      await bookEventApi(event.id, tickets);
      addToast(`Booked ${tickets} ticket${tickets > 1 ? 's' : ''} for ${event.name}`, 'success');
      onSuccess?.();
      onClose();
    } catch (err) {
      const msg = err.message || 'Booking failed';
      setError(msg);
      addToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Reserve Tickets
            </p>
            <h2 id="booking-modal-title" className="mt-1 text-xl font-bold text-slate-900">
              {event.name}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {event.venue} · {formatDateTime(event.date_time)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
          >
            {error}
          </div>
        )}

        <div className="mt-6 space-y-4">
          <div className="flex items-center justify-between rounded-xl bg-slate-50 p-4">
            <div>
              <span className="block text-sm font-medium text-slate-700">Tickets</span>
              <span className="text-xs text-slate-500">{event.seats_available} seats available</span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease tickets"
                disabled={tickets <= 1 || submitting}
                onClick={() => setTickets((t) => Math.max(1, t - 1))}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Minus className="h-4 w-4" />
              </button>

              <span className="w-8 text-center text-base font-bold text-slate-900">{tickets}</span>

              <button
                type="button"
                aria-label="Increase tickets"
                disabled={tickets >= maxSeats || submitting}
                onClick={() => setTickets((t) => Math.min(maxSeats, t + 1))}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-4">
            <span className="text-sm font-medium text-slate-600">
              Total ({formatPrice(event.ticket_price)} × {tickets})
            </span>
            <span data-testid="booking-total" className="text-2xl font-bold text-slate-900">
              {formatPrice(total)}
            </span>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-60"
          >
            {submitting ? 'Booking...' : 'Confirm Booking'}
          </button>
        </div>
      </div>
    </div>
  );
}
