import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, PlusCircle, Trash2 } from 'lucide-react';
import { deleteEventApi, searchEventsApi } from '../api/events.js';
import AddSeatsModal from '../components/AddSeatsModal.jsx';
import CategoryBadge from '../components/CategoryBadge.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import EventFormModal from '../components/EventFormModal.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDateTime, formatPrice } from '../utils/format.js';

export default function AdminPage() {
  const { addToast } = useToast();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formModalState, setFormModalState] = useState({ open: false, event: null });
  const [seatsTarget, setSeatsTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const data = await searchEventsApi({ include_past: true });
      setEvents(data);
    } catch (err) {
      addToast(err.message || 'Failed to load events', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteEventApi(deleteTarget.id);
      addToast(`Deleted ${deleteTarget.name}`, 'success');
      setDeleteTarget(null);
      await loadEvents();
    } catch (err) {
      addToast(err.message || 'Unable to delete event', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const totalSeats = events.reduce((sum, evt) => sum + evt.seats_available, 0);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Admin Event Management
          </h1>
          <p className="text-sm text-slate-600">
            Create events, adjust capacities, and update schedules.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFormModalState({ open: true, event: null })}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
        >
          <Plus className="h-4 w-4" />
          New Event
        </button>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Total Events</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{events.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Available Seats</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{totalSeats}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Sold Out Events</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {events.filter((e) => e.seats_available === 0).length}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-semibold text-slate-900">No events created yet</p>
          <p className="mt-1 text-sm text-slate-500">Click New Event to publish your first one.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Date &amp; Time</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Seats</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((evt) => (
                <tr key={evt.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">
                    {evt.event_code}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{evt.name}</div>
                    <div className="text-xs text-slate-500">{evt.venue}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <CategoryBadge category={evt.category} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {formatDateTime(evt.date_time)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                    {formatPrice(evt.ticket_price)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">
                    {evt.seats_available}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFormModalState({ open: true, event: evt })}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setSeatsTarget(evt)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                      >
                        <PlusCircle className="h-3.5 w-3.5" />
                        Add Seats
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(evt)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <EventFormModal
        open={formModalState.open}
        event={formModalState.event}
        onClose={() => setFormModalState({ open: false, event: null })}
        onSuccess={loadEvents}
      />

      <AddSeatsModal
        event={seatsTarget}
        onClose={() => setSeatsTarget(null)}
        onSuccess={loadEvents}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete event?"
        message={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}" (${deleteTarget.event_code})? Events with confirmed bookings cannot be deleted.`
            : ''
        }
        confirmLabel="Confirm Delete"
        cancelLabel="Cancel"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </main>
  );
}
