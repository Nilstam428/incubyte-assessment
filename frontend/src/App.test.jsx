import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App.jsx';

describe('App scaffold', () => {
  it('renders StagePass sign-in screen for unauthenticated visitors', async () => {
    render(<App />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument()
    );
    expect(screen.getByText(/StagePass/i)).toBeInTheDocument();
  });
});
