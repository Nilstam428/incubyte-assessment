import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App.jsx';

describe('App scaffold', () => {
  it('renders application title', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /StagePass Event Booking/i })).toBeInTheDocument();
  });
});
