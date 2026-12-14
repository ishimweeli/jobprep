import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { renderWithProviders } from '../test/utils';
import { QueryError } from './states';

describe('QueryError', () => {
  it('a job or test that does not exist (404) says so, not "check your internet connection"', () => {
    renderWithProviders(<QueryError error={new ApiError(404, 'mock_test_not_found')} what="this mock test" onRetry={vi.fn()} />, { route: '/rw/tests/nothing' });
    expect(screen.getByRole('heading', { name: /can’t find that page/i })).toBeInTheDocument();
    expect(screen.queryByText(/internet connection/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Find mock tests' })).toHaveAttribute('href', '/rw/tests');
  });

  it('a dropped connection still offers Try again', () => {
    renderWithProviders(<QueryError error={new ApiError(0, 'network_error')} what="this mock test" onRetry={vi.fn()} />, { route: '/rw/tests/x' });
    expect(screen.getByText('We could not load this mock test')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
