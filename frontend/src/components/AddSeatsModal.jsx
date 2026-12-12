import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { addSeatsApi } from '../api/events.js';
import { useToast } from '../context/ToastContext.jsx';

export default function AddSeatsModal({ event, onClose, onSuccess }) {
  const { addToast } = useToast();
  const [seats, setSeats] = useState('10');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setSeats('10');
    setError('');
  }, [event]);

  useEffect(() => {
    if (!event) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [event, submitting, onClose]);

  if (!event) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const num = Number(seats);
    if (!Number.isInteger(num) || num < 1) {
      setError('Enter a whole number of at least 1 seat');
      return;
    }
    setSubmitting(true);
    try {
      await addSeatsApi(event.id, num);
      addToast(`Added ${num} seats to ${event.name}`, 'success');
      onSuccess?.();
      onClose();
    } catch (err) {
      const msg = err.message || 'Unable to add seats';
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
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-seats-title"
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="add-seats-title" className="text-lg font-bold text-slate-900">
            Add Seats
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          {event.name} (currently {event.seats_available} seats)
        </p>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
          >
            {error}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="seats-to-add" className="block text-sm font-medium text-slate-700">
              Seats to add
            </label>
            <input
              id="seats-to-add"
              type="number"
              min="1"
              step="1"
              value={seats}
              onChange={(e) => setSeats(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex items-center justify-end gap-3">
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
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? 'Adding...' : 'Confirm Add Seats'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
