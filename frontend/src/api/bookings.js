import { apiRequest } from './client.js';

export function getMyBookingsApi() {
  return apiRequest('/api/bookings/me');
}

export function cancelBookingApi(bookingId) {
  return apiRequest(`/api/bookings/${bookingId}/cancel`, {
    method: 'POST',
  });
}
