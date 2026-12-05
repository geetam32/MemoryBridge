import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { VoiceOrb, type VoiceOrbState } from '../../../components/patient/companion/VoiceOrb';
import { MemoryVideoPlayer } from '../../../components/patient/memories/MemoryVideoPlayer';
import { PatientProvider } from '../../../components/patient/PatientContext';
import { ComfortMode } from '../../../components/patient/safety/ComfortMode';
import { LanguageSelector } from '../../../components/patient/accessibility/LanguageSelector';
import { PatientGreeting } from '../../../components/patient/home/PatientGreeting';

function renderWithPatientContext(ui: React.ReactNode) {
  return render(
    <MemoryRouter>
      <PatientProvider>{ui}</PatientProvider>
    </MemoryRouter>,
  );
}

describe('Memora AI Patient Panel Components', () => {
  it('renders all 8 VoiceOrb states with readable labels', () => {
    const states: Array<[VoiceOrbState, string]> = [
      ['idle', 'Ready to talk'],
      ['requesting_permission', 'Waiting for microphone access'],
      ['listening', "I'm listening"],
      ['processing', 'One moment'],
      ['speaking', 'Memora is speaking'],
      ['paused', 'Conversation paused'],
      ['error', "Let's try again"],
      ['offline', 'Connection unavailable'],
    ];

    for (const [state, expectedLabel] of states) {
      const { unmount } = renderWithPatientContext(<VoiceOrb state={state} audioLevel={0.4} />);
      expect(screen.getByText(expectedLabel)).toBeInTheDocument();
      unmount();
    }
  });

  it('switches languages equally between English, Telugu, and Tenglish', () => {
    renderWithPatientContext(
      <div>
        <LanguageSelector />
        <PatientGreeting patientName="Lakshmi" />
      </div>,
    );

    expect(screen.getByText('Hello, Lakshmi.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'తెలుగు' }));
    expect(screen.getByText('నమస్కారం, Lakshmi.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tenglish' }));
    expect(screen.getByText('Hello, Lakshmi.')).toBeInTheDocument();
    expect(screen.getByText('Meeru em cheyali anukuntunnaru?')).toBeInTheDocument();
  });

  it('renders ComfortMode break screen with Resume, Return home, and Stop & Exit', () => {
    renderWithPatientContext(<ComfortMode />);
    expect(screen.getByText('Would you like a break?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Resume activity/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Return home/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Stop & Exit/i })).toBeInTheDocument();
  });

  it('renders MemoryVideoPlayer with AI disclosure and accessible controls', () => {
    const onExit = vi.fn();
    renderWithPatientContext(
      <MemoryVideoPlayer
        src="https://example.com/memory.mp4"
        title="Garden Morning"
        originType="ai_recreation"
        onExit={onExit}
      />,
    );

    expect(screen.getByText('Garden Morning')).toBeInTheDocument();
    expect(screen.getByText('A recreated video made from family photographs.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Play$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Replay$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Exit video$/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Exit video/i }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});
