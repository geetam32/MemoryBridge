import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Modal } from '../Modal';

function ModalHarness() {
  const [open, setOpen] = useState(false);
  const [nestedOpen, setNestedOpen] = useState(false);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open Dialog
      </button>
      <Modal open={open} title="Parent Dialog" onClose={() => setOpen(false)}>
        <button type="button" onClick={() => setNestedOpen(true)}>
          Open Nested
        </button>
        <input aria-label="Dialog Input" />
        <Modal open={nestedOpen} title="Nested Dialog" onClose={() => setNestedOpen(false)}>
          <button type="button" onClick={() => setNestedOpen(false)}>
            Confirm Nested
          </button>
        </Modal>
      </Modal>
    </div>
  );
}

describe('Modal accessibility and focus management', () => {
  it('moves initial focus into modal, traps Tab/Shift+Tab, closes on Escape, and restores focus', () => {
    render(<ModalHarness />);

    const trigger = screen.getByRole('button', { name: 'Open Dialog' });
    trigger.focus();
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);

    const closeBtn = screen.getByRole('button', { name: 'Close modal' });
    const nestedTrigger = screen.getByRole('button', { name: 'Open Nested' });
    const dialogInput = screen.getByLabelText('Dialog Input');

    // Initial focus moves inside the modal (first focusable is close button)
    expect(closeBtn).toHaveFocus();

    // Shift+Tab from first focusable wraps to last focusable
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(dialogInput).toHaveFocus();

    // Tab from last focusable wraps back to first focusable
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(closeBtn).toHaveFocus();

    // Open nested modal and press Escape: only nested modal closes
    fireEvent.click(nestedTrigger);
    expect(screen.getByRole('dialog', { name: 'Nested Dialog' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Nested Dialog' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Parent Dialog' })).toBeInTheDocument();

    // Press Escape again: parent modal closes and restores focus to trigger
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Parent Dialog' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
