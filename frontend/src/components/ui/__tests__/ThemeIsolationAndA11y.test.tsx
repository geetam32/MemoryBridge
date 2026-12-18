import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DesignSystemPreviewPage } from '../../../features/dev/DesignSystemPreviewPage';
import { AsyncErrorBlock, Badge, Button, Card, Skeleton } from '../index';

describe('Theme isolation, token integrity, and patient accessibility', () => {
  it('renders Skeleton with theme-aware class and no hardcoded cool-grey hex values', () => {
    const { container } = render(<Skeleton height="24px" width="50%" />);
    const skeleton = container.querySelector('.ui-skeleton') as HTMLElement | null;

    expect(skeleton).not.toBeNull();
    expect(skeleton).toHaveClass('ui-skeleton-animated');
    expect(skeleton).toHaveAttribute('aria-hidden', 'true');
    const inlineStyle = skeleton?.getAttribute('style') ?? '';
    expect(inlineStyle).not.toContain('#e9eaf0');
    expect(inlineStyle).not.toContain('#f4f5f9');

    const { container: staticContainer } = render(<Skeleton animate={false} />);
    const staticSkeleton = staticContainer.querySelector('.ui-skeleton');
    expect(staticSkeleton).not.toHaveClass('ui-skeleton-animated');
  });

  it('isolates .memora-patient-shell and patient accessibility classes from caregiver night mode', () => {
    render(
      <div className="cg-shell" data-caregiver-theme="night" data-testid="caregiver-shell">
        <div
          className="memora-patient-shell memora-scale-extra-large memora-high-contrast memora-reduced-motion memora-density-spacious memora-touch-large"
          data-testid="patient-shell"
        >
          <Skeleton height="24px" width="50%" />
          <Button variant="primary" loading>
            Saving
          </Button>
          <Card tone="lavender" title="Warm Memory">
            <Badge variant="approved">Approved</Badge>
          </Card>
          <AsyncErrorBlock message="Sample error" />
        </div>
      </div>,
    );

    const caregiverShell = screen.getByTestId('caregiver-shell');
    const patientShell = screen.getByTestId('patient-shell');

    expect(caregiverShell).toHaveAttribute('data-caregiver-theme', 'night');
    expect(patientShell).not.toHaveAttribute('data-caregiver-theme');
    expect(patientShell).toHaveClass(
      'memora-patient-shell',
      'memora-scale-extra-large',
      'memora-high-contrast',
      'memora-reduced-motion',
      'memora-density-spacious',
      'memora-touch-large',
    );

    const loadingBtn = screen.getByRole('button', { name: 'Saving' });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Sample error');
  });

  it('renders the dev-only DesignSystemPreviewPage and toggles caregiver/patient accessibility modes', () => {
    render(<DesignSystemPreviewPage />);
    expect(screen.getByText(/Memora Design System Preview/i)).toBeInTheDocument();
    expect(screen.getByText(/నమస్కారం, లక్ష్మీ గారు/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Caregiver Night' }));
    const rootShell = document.querySelector('.cg-shell');
    expect(rootShell).toHaveAttribute('data-caregiver-theme', 'night');

    fireEvent.click(screen.getByRole('button', { name: /Scale: extra-large/i }));
    fireEvent.click(screen.getByRole('button', { name: /High Contrast: Off/i }));
    fireEvent.click(screen.getByRole('button', { name: /Reduced Motion: Off/i }));

    const patientShell = document.querySelector('.memora-patient-shell');
    expect(patientShell).toHaveClass(
      'memora-scale-extra-large',
      'memora-high-contrast',
      'memora-reduced-motion',
    );
  });
});
