import { apiRequest } from './client.js';

export function getUpcomingEventsApi() {
  return apiRequest('/api/events');
}

export function searchEventsApi(filters = {}) {
  const params = new URLSearchParams();
  if (filters.name?.trim()) params.set('name', filters.name.trim());
  if (filters.venue?.trim()) params.set('venue', filters.venue.trim());
  if (filters.category) params.set('category', filters.category);
  if (filters.date_from) {
    params.set('date_from', new Date(`${filters.date_from}T00:00:00`).toISOString());
  }
  if (filters.date_to) {
    params.set('date_to', new Date(`${filters.date_to}T23:59:59`).toISOString());
  }
  if (filters.price_min !== '' && filters.price_min !== undefined) {
    params.set('price_min', String(filters.price_min));
  }
  if (filters.price_max !== '' && filters.price_max !== undefined) {
    params.set('price_max', String(filters.price_max));
  }
  if (filters.include_past) {
    params.set('include_past', 'true');
  }
  const qs = params.toString();
  return apiRequest(qs ? `/api/events/search?${qs}` : '/api/events/search');
}

export function bookEventApi(eventId, tickets) {
  return apiRequest(`/api/events/${eventId}/book`, {
    method: 'POST',
    body: { tickets },
  });
}

export function createEventApi(payload) {
  return apiRequest('/api/events', {
    method: 'POST',
    body: payload,
  });
}

export function updateEventApi(eventId, payload) {
  return apiRequest(`/api/events/${eventId}`, {
    method: 'PUT',
    body: payload,
  });
}

export function deleteEventApi(eventId) {
  return apiRequest(`/api/events/${eventId}`, {
    method: 'DELETE',
  });
}

export function addSeatsApi(eventId, seats) {
  return apiRequest(`/api/events/${eventId}/add-seats`, {
    method: 'POST',
    body: { seats },
  });
}
