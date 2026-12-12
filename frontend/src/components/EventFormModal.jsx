import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { createEventApi, updateEventApi } from '../api/events.js';
import { useToast } from '../context/ToastContext.jsx';

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre'];

function toLocalInputValue(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function EventFormModal({ open, event, onClose, onSuccess }) {
  const { addToast } = useToast();
  const isEdit = Boolean(event);

  const [form, setForm] = useState({
    event_code: '',
    name: '',
    venue: '',
    category: 'concert',
    date_time: '',
    ticket_price: '0',
    seats_available: '0',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setServerError('');
    if (event) {
      setForm({
        event_code: event.event_code || '',
        name: event.name || '',
        venue: event.venue || '',
        category: event.category || 'concert',
        date_time: toLocalInputValue(event.date_time),
        ticket_price: String(event.ticket_price ?? '0'),
        seats_available: String(event.seats_available ?? '0'),
      });
    } else {
      setForm({
        event_code: '',
        name: '',
        venue: '',
        category: 'concert',
        date_time: '',
        ticket_price: '25.00',
        seats_available: '50',
      });
    }
  }, [open, event]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const setField = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const validate = () => {
    const next = {};
    if (!form.event_code.trim()) next.event_code = 'Event code is required';
    if (!form.name.trim()) next.name = 'Event name is required';
    if (!form.venue.trim()) next.venue = 'Venue is required';
    if (!form.date_time) next.date_time = 'Date and time is required';
    const price = Number(form.ticket_price);
    if (Number.isNaN(price) || price < 0) next.ticket_price = 'Price must be 0 or greater';
    const seats = Number(form.seats_available);
    if (!Number.isInteger(seats) || seats < 0) {
      next.seats_available = 'Seats must be a whole number >= 0';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!validate()) return;

    const payload = {
      event_code: form.event_code.trim(),
      name: form.name.trim(),
      venue: form.venue.trim(),
      category: form.category,
      date_time: new Date(form.date_time).toISOString(),
      ticket_price: Number(form.ticket_price).toFixed(2),
      seats_available: Number(form.seats_available),
    };

    setSubmitting(true);
    try {
      if (isEdit) {
        await updateEventApi(event.id, payload);
        addToast(`Updated ${payload.name}`, 'success');
      } else {
        await createEventApi(payload);
        addToast(`Created ${payload.name}`, 'success');
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      const msg = err.message || 'Unable to save event';
      setServerError(msg);
      addToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-form-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h2 id="event-form-title" className="text-xl font-bold text-slate-900">
            {isEdit ? 'Edit Event' : 'Create Event'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {serverError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
          >
            {serverError}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="evt-code" className="block text-sm font-medium text-slate-700">
                Event Code
              </label>
              <input
                id="evt-code"
                type="text"
                value={form.event_code}
                onChange={setField('event_code')}
                placeholder="EVT-101"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              {errors.event_code && (
                <p className="mt-1 text-xs text-rose-600">{errors.event_code}</p>
              )}
            </div>

            <div>
              <label htmlFor="evt-category" className="block text-sm font-medium text-slate-700">
                Category
              </label>
              <select
                id="evt-category"
                value={form.category}
                onChange={setField('category')}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm capitalize focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="evt-name" className="block text-sm font-medium text-slate-700">
              Event Name
            </label>
            <input
              id="evt-name"
              type="text"
              value={form.name}
              onChange={setField('name')}
              placeholder="Symphony Under the Stars"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="evt-venue" className="block text-sm font-medium text-slate-700">
              Venue
            </label>
            <input
              id="evt-venue"
              type="text"
              value={form.venue}
              onChange={setField('venue')}
              placeholder="Grand Concert Hall"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {errors.venue && <p className="mt-1 text-xs text-rose-600">{errors.venue}</p>}
          </div>

          <div>
            <label htmlFor="evt-date" className="block text-sm font-medium text-slate-700">
              Date &amp; Time
            </label>
            <input
              id="evt-date"
              type="datetime-local"
              value={form.date_time}
              onChange={setField('date_time')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {errors.date_time && <p className="mt-1 text-xs text-rose-600">{errors.date_time}</p>}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="evt-price" className="block text-sm font-medium text-slate-700">
                Ticket Price ($)
              </label>
              <input
                id="evt-price"
                type="number"
                min="0"
                step="0.01"
                value={form.ticket_price}
                onChange={setField('ticket_price')}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              {errors.ticket_price && (
                <p className="mt-1 text-xs text-rose-600">{errors.ticket_price}</p>
              )}
            </div>

            <div>
              <label htmlFor="evt-seats" className="block text-sm font-medium text-slate-700">
                Seats Available
              </label>
              <input
                id="evt-seats"
                type="number"
                min="0"
                step="1"
                value={form.seats_available}
                onChange={setField('seats_available')}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              {errors.seats_available && (
                <p className="mt-1 text-xs text-rose-600">{errors.seats_available}</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
