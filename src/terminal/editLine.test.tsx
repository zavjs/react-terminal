// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, act, fireEvent } from '@testing-library/react';
import Terminal from './index';

const flush = (ms = 20) =>
  act(async () => { await new Promise(r => setTimeout(r, ms)); });

const findEditable = (container: HTMLElement): HTMLElement => {
  const el = container.querySelector('[contenteditable="true"]');
  if (!el) throw new Error('editable element not found');
  return el as HTMLElement;
};

/** Simulate user typing by writing into the DOM (as the browser does on a
 *  keystroke) and then dispatching the React `input` event the handler
 *  listens for. State is what the shell reads, so this is the only reliable
 *  way to drive the edit buffer from a test. */
const userType = (el: HTMLElement, text: string) => {
  el.textContent = text;
  fireEvent.input(el);
};

describe('edit line state', () => {
  it('user typing fills the edit buffer and Enter reads from state, not textContent', async () => {
    const seen: string[] = [];
    const { container } = render(<Terminal onCommand={(cmd) => seen.push(cmd)} />);
    await flush();
    const editable = findEditable(container);
    userType(editable, 'pwd');
    // Mutate the DOM behind React's back before Enter; the state still
    // holds 'pwd', so that is what the shell must receive.
    editable.textContent = 'xxx';
    fireEvent.keyDown(editable, { key: 'Enter' });
    await flush();
    expect(seen).toEqual(['pwd']);
  });

  it('Ctrl-U clears the edit buffer', async () => {
    const { container } = render(<Terminal />);
    await flush();
    const editable = findEditable(container);
    userType(editable, 'half-typed');
    expect(editable.textContent).toBe('half-typed');
    fireEvent.keyDown(editable, { key: 'u', ctrlKey: true });
    await flush();
    expect(editable.textContent).toBe('');
  });

  it('Ctrl-C clears the edit buffer', async () => {
    const { container } = render(<Terminal />);
    await flush();
    const editable = findEditable(container);
    userType(editable, 'junk');
    fireEvent.keyDown(editable, { key: 'c', ctrlKey: true });
    await flush();
    expect(editable.textContent).toBe('');
  });

  it('ArrowUp after submitting a command renders the previous command into the line', async () => {
    const { container } = render(<Terminal />);
    await flush();
    const editable = findEditable(container);
    userType(editable, 'pwd');
    fireEvent.keyDown(editable, { key: 'Enter' });
    await flush();
    fireEvent.keyDown(editable, { key: 'ArrowUp' });
    await flush();
    expect(editable.textContent).toBe('pwd');
  });

  it('Tab completion writes the resolved match into the line', async () => {
    const { container } = render(<Terminal />);
    await flush();
    const editable = findEditable(container);
    userType(editable, 'hist');
    fireEvent.keyDown(editable, { key: 'Tab' });
    await flush();
    expect(editable.textContent).toBe('history');
  });

  it('Enter clears the line before executing', async () => {
    const seen: string[] = [];
    const { container } = render(<Terminal onCommand={(cmd) => seen.push(cmd)} />);
    await flush();
    const editable = findEditable(container);
    userType(editable, 'pwd');
    fireEvent.keyDown(editable, { key: 'Enter' });
    await flush();
    expect(editable.textContent).toBe('');
    expect(seen).toEqual(['pwd']);
  });
});
