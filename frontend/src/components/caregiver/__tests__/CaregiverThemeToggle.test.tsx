import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppProviders, useAppContext } from '../../../app/providers';
import { CaregiverThemeToggle } from '../CaregiverThemeToggle';

function ThemeProbe() {
  const { caregiverTheme } = useAppContext();
  return <div data-caregiver-theme={caregiverTheme}>Theme: {caregiverTheme}</div>;
}

describe('CaregiverThemeToggle', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('toggles caregiver night mode with accessible state and persists to localStorage', () => {
    render(
      <AppProviders>
        <CaregiverThemeToggle />
        <ThemeProbe />
      </AppProviders>,
    );

    const toggle = screen.getByRole('button', { name: /Switch caregiver theme to night mode/i });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveTextContent('Day Mode');
    expect(screen.getByText('Theme: day')).toHaveAttribute('data-caregiver-theme', 'day');

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(toggle).toHaveAttribute('aria-label', 'Switch caregiver theme to day mode');
    expect(toggle).toHaveTextContent('Night Mode');
    expect(screen.getByText('Theme: night')).toHaveAttribute('data-caregiver-theme', 'night');
    expect(localStorage.getItem('memora-caregiver-theme')).toBe('night');

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveTextContent('Day Mode');
    expect(localStorage.getItem('memora-caregiver-theme')).toBe('day');
  });

  it('restores persisted night mode from localStorage on mount', () => {
    localStorage.setItem('memora-caregiver-theme', 'night');

    render(
      <AppProviders>
        <CaregiverThemeToggle />
      </AppProviders>,
    );

    const toggle = screen.getByRole('button', { name: /Switch caregiver theme to day mode/i });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(toggle).toHaveTextContent('Night Mode');
  });
});
