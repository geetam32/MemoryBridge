import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import { landingTranslations } from '../../../lib/i18n/landingTranslations';
import type { AuthContextValue } from '../AuthProvider';
import { LandingPage } from '../LandingPage';

const mockUseAuth = vi.fn<() => AuthContextValue>();

vi.mock('../AuthProvider', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('../useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

function makeAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    session: null,
    user: null,
    caregiver: null,
    loading: false,
    signIn: async () => {},
    signUp: async () => ({ needsEmailConfirmation: false }),
    signOut: async () => {},
    refreshProfile: async () => {},
    ...overrides,
  };
}

function renderLandingPage() {
  return render(
    <MemoryRouter>
      <AppProviders>
        <LandingPage />
      </AppProviders>
    </MemoryRouter>,
  );
}

describe('LandingPage', () => {
  beforeEach(() => {
    mockUseAuth.mockReturnValue(makeAuthValue());
    document.documentElement.lang = 'en';
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders navigation links, hero headline, CTAs, and verified routes for guests', () => {
    renderLandingPage();
    const en = landingTranslations.en;

    expect(screen.getByRole('link', { name: en.nav.skipToContent })).toHaveAttribute(
      'href',
      '#main-content',
    );
    expect(
      screen.getByRole('heading', { level: 1, name: en.hero.headline }),
    ).toBeInTheDocument();

    const primaryNav = screen.getByRole('navigation', { name: 'Primary navigation' });
    expect(within(primaryNav).getByRole('link', { name: en.nav.home })).toHaveAttribute(
      'href',
      '#top',
    );
    expect(within(primaryNav).getByRole('link', { name: en.nav.features })).toHaveAttribute(
      'href',
      '#features',
    );
    expect(within(primaryNav).getByRole('link', { name: en.nav.howItWorks })).toHaveAttribute(
      'href',
      '#how-it-works',
    );
    expect(within(primaryNav).getByRole('link', { name: en.nav.about })).toHaveAttribute(
      'href',
      '#about',
    );

    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: en.nav.patientAccess })).toHaveAttribute(
      'href',
      '/patient',
    );
    expect(within(header).getByRole('link', { name: en.nav.signIn })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(within(header).getByRole('link', { name: en.nav.getStarted })).toHaveAttribute(
      'href',
      '/register',
    );

    const heroGetStarted = screen
      .getAllByRole('link', { name: new RegExp(en.hero.primaryCta, 'i') })
      .find((el) => el.getAttribute('href') === '/register');
    expect(heroGetStarted).toBeDefined();

    const exploreCtas = screen.getAllByRole('link', {
      name: new RegExp(en.hero.secondaryCta, 'i'),
    });
    expect(exploreCtas[0]).toHaveAttribute('href', '#preview');
  });

  it('shows caregiver dashboard shortcut when user is authenticated', () => {
    mockUseAuth.mockReturnValue(
      makeAuthValue({ user: { id: 'caregiver-1' } as AuthContextValue['user'] }),
    );
    renderLandingPage();
    const en = landingTranslations.en;

    const header = screen.getByRole('banner');
    const dashboardLinks = within(header).getAllByRole('link', {
      name: new RegExp(en.nav.dashboardShortcut, 'i'),
    });
    expect(dashboardLinks[0]).toHaveAttribute('href', '/caregiver/dashboard');
  });

  it('opens mobile menu drawer and closes on Escape while restoring focus', () => {
    renderLandingPage();
    const en = landingTranslations.en;

    const trigger = screen.getByRole('button', { name: en.nav.openMenu });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const drawer = document.getElementById('lp-mobile-drawer');
    expect(drawer).toBeVisible();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(drawer).not.toBeVisible();
    expect(document.activeElement).toBe(trigger);
  });

  it('toggles between English and Telugu copy and updates document lang', () => {
    renderLandingPage();
    const en = landingTranslations.en;
    const te = landingTranslations.te;

    const teButtons = screen.getAllByRole('button', { name: 'తెలుగు' });
    fireEvent.click(teButtons[0]);

    expect(document.documentElement.lang).toBe('te');
    expect(teButtons[0]).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('heading', { level: 1, name: te.hero.headline }),
    ).toBeInTheDocument();
    expect(screen.getByText(te.preview.demoBadge)).toBeInTheDocument();

    const enButtons = screen.getAllByRole('button', { name: 'English' });
    fireEvent.click(enButtons[0]);

    expect(document.documentElement.lang).toBe('en');
    expect(enButtons[0]).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('heading', { level: 1, name: en.hero.headline }),
    ).toBeInTheDocument();
  });

  it('supports interactive preview tabs, keyboard navigation, caregiver approval demo, comfort toggle, and continuity stepper', () => {
    renderLandingPage();
    const en = landingTranslations.en;

    expect(screen.getByText(en.preview.demoBadge)).toBeInTheDocument();

    const patientTab = screen.getByRole('tab', { name: en.preview.tabs.patient });
    const caregiverTab = screen.getByRole('tab', { name: en.preview.tabs.caregiver });
    const continuityTab = screen.getByRole('tab', { name: en.preview.tabs.continuity });

    expect(patientTab).toHaveAttribute('aria-selected', 'true');

    // Patient Comfort Mode toggle
    const comfortBtn = screen.getByRole('button', {
      name: en.preview.patient.comfortLabel,
    });
    fireEvent.click(comfortBtn);
    expect(screen.getByText(en.preview.patient.calmMessage)).toBeInTheDocument();

    // Keyboard navigation from patient tab to caregiver tab
    fireEvent.keyDown(patientTab, { key: 'ArrowRight' });
    expect(caregiverTab).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByRole('heading', { level: 3, name: en.preview.caregiver.panelTitle }),
    ).toBeVisible();

    // Caregiver approval workflow demo
    expect(screen.getByText(en.preview.caregiver.pendingStateLabel)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en.preview.caregiver.approveBtn }));
    expect(screen.getByText(en.preview.caregiver.approvedStateLabel)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: en.preview.caregiver.rejectBtn }));
    expect(screen.getByText(en.preview.caregiver.rejectedStateLabel)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: en.preview.caregiver.resetBtn }));
    expect(screen.getByText(en.preview.caregiver.pendingStateLabel)).toBeInTheDocument();

    // Switch to Memory Continuity Journey tab and step through stages
    fireEvent.click(continuityTab);
    expect(continuityTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(`${en.preview.continuity.stepLabel} 1 / 5`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: en.preview.continuity.nextStep }));
    expect(screen.getByText(`${en.preview.continuity.stepLabel} 2 / 5`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: en.preview.continuity.prevStep }));
    expect(screen.getByText(`${en.preview.continuity.stepLabel} 1 / 5`)).toBeInTheDocument();
  });

  it('supports FAQ accordion click and keyboard navigation', () => {
    renderLandingPage();
    const en = landingTranslations.en;

    const firstFaq = en.faq.items[0];
    const secondFaq = en.faq.items[1];

    const firstTrigger = screen.getByRole('button', { name: firstFaq.question });
    const secondTrigger = screen.getByRole('button', { name: secondFaq.question });

    expect(firstTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(secondTrigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.keyDown(firstTrigger, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(secondTrigger);

    fireEvent.click(secondTrigger);
    expect(secondTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(firstTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(secondFaq.answer)).toBeVisible();
  });

  it('renders Team Spirit and HackOverflow 2K26 attribution in footer', () => {
    renderLandingPage();
    const en = landingTranslations.en;

    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByText(en.teamFooter.teamName)).toBeInTheDocument();
    expect(within(footer).getAllByText(new RegExp(en.teamFooter.eventName)).length).toBeGreaterThan(0);
  });
});
