import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Feedback, { FEEDBACK_MAX, issueUrl } from '../../src/components/Feedback';
import { translate } from '../../src/i18n';

afterEach(() => vi.restoreAllMocks());

describe('feedback box', () => {
  it('writes the message into a new issue of the project, with nothing the visitor did not type', () => {
    const u = new URL(issueUrl('idea', 'Add ğüş & more\nplease'));
    expect(u.origin + u.pathname).toBe('https://github.com/Denizprof/Guardians-of-the-cosmos/issues/new');
    expect(u.searchParams.get('title')).toBe('Idea: Add ğüş & more');
    expect(u.searchParams.get('body')).toBe('Add ğüş & more\nplease\n\n(Written in the feedback box of globalsar.earth)');
  });
  it('stays short enough for a link at the longest message', () => {
    expect(issueUrl('problem', 'ğ'.repeat(FEEDBACK_MAX)).length).toBeLessThan(8000);
  });
  it('sends nothing itself: it opens GitHub, and says the message is public there', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<Feedback onClose={() => {}} />);
    expect(screen.getByRole('dialog', { name: 'Send feedback' })).toBeInTheDocument();
    expect(screen.getByText(/anyone can read it/)).toBeInTheDocument();
    const send = screen.getByRole('button', { name: 'Continue on GitHub' });
    expect(send).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', { name: 'Problem' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Your message' }), 'The bar is stuck');
    await userEvent.click(send);
    expect(open).toHaveBeenCalledWith(issueUrl('problem', 'The bar is stuck'), '_blank', 'noopener');
  });
  it('closes with Escape', async () => {
    const onClose = vi.fn();
    render(<Feedback onClose={onClose} />);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });
  it('speaks Turkish', () => {
    for (const s of ['Send feedback', 'Problem', 'Idea', 'Question', 'Your message', 'Continue on GitHub', 'Copy text']) expect(translate(s, 'tr'), s).not.toBe(s);
  });
});
