import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, MapPin, Ticket } from 'lucide-react';
import { cancelBookingApi, getMyBookingsApi } from '../api/bookings.js';
import CategoryBadge from '../components/CategoryBadge.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDateTime, formatPrice } from '../utils/format.js';

export default function BookingsPage() {
  const { addToast } = useToast();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getMyBookingsApi();
      setBookings(data);
    } catch (err) {
      addToast(err.message || 'Failed to load bookings', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await cancelBookingApi(cancelTarget.id);
      addToast(`Cancelled booking for ${cancelTarget.event.name}`, 'success');
      setCancelTarget(null);
      await loadBookings();
    } catch (err) {
      addToast(err.message || 'Unable to cancel booking', 'error');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Bookings</h1>
        <p className="text-sm text-slate-600">
          Review your reservations and cancel upcoming tickets if plans change.
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <Ticket className="h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">No bookings yet</h2>
          <p className="mt-1 text-sm text-slate-500">
            Find an upcoming event and reserve your seats.
          </p>
          <Link
            to="/"
            className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Browse events
          </Link>
        </div>
      ) : (
        <ul className="space-y-4">
          {bookings.map((booking) => {
            const canCancel =
              booking.status === 'confirmed' &&
              new Date(booking.event.date_time).getTime() > Date.now();

            return (
              <li
                key={booking.id}
                className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryBadge category={booking.event.category} />
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                        booking.status === 'confirmed'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {booking.status}
                    </span>
                    <span className="text-xs text-slate-400">
                      Booked {formatDateTime(booking.booked_at)}
                    </span>
                  </div>

                  <h2 className="text-lg font-bold text-slate-900">{booking.event.name}</h2>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-4 w-4 text-slate-400" />
                      {booking.event.venue}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-4 w-4 text-slate-400" />
                      {formatDateTime(booking.event.date_time)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0 sm:flex-col sm:items-end">
                  <div className="sm:text-right">
                    <p className="text-sm text-slate-600">
                      {booking.tickets} ticket{booking.tickets > 1 ? 's' : ''}
                    </p>
                    <p className="text-lg font-bold text-slate-900">
                      {formatPrice(booking.total_price)}
                    </p>
                  </div>

                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(booking)}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                    >
                      Cancel Booking
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel booking?"
        message={
          cancelTarget
            ? `Are you sure you want to cancel ${cancelTarget.tickets} ticket(s) for ${cancelTarget.event.name}? Your seats will be released.`
            : ''
        }
        confirmLabel="Confirm Cancellation"
        cancelLabel="Keep Booking"
        busy={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </main>
  );
}
