import { describe, it, expect } from 'vitest';
import {
  phoneMenuReducer,
  initialPhoneMenuState,
  type PhoneMenuState,
} from './phoneMenuState';

describe('phoneMenuReducer: open / close', () => {
  it('open() opens the menu with an empty path', () => {
    const next = phoneMenuReducer(initialPhoneMenuState, { type: 'open' });
    expect(next.open).toBe(true);
    expect(next.path).toEqual([]);
  });

  it('open() is a no-op when already open', () => {
    const state: PhoneMenuState = { open: true, path: ['writing'], confirm: null };
    expect(phoneMenuReducer(state, { type: 'open' })).toBe(state);
  });

  it('close() resets to initial', () => {
    const state: PhoneMenuState = { open: true, path: ['writing', 'archive'], confirm: null };
    expect(phoneMenuReducer(state, { type: 'close' })).toEqual(initialPhoneMenuState);
  });

  it('close() is a no-op when already closed', () => {
    expect(phoneMenuReducer(initialPhoneMenuState, { type: 'close' })).toBe(initialPhoneMenuState);
  });
});

describe('phoneMenuReducer: toggleAt', () => {
  it('sets the path at level 0', () => {
    const next = phoneMenuReducer({ open: true, path: [], confirm: null }, { type: 'toggleAt', level: 0, id: 'writing' });
    expect(next.path).toEqual(['writing']);
  });

  it('replaces a sibling at the same level (only one open per level)', () => {
    const next = phoneMenuReducer({ open: true, path: ['writing'], confirm: null }, { type: 'toggleAt', level: 0, id: 'projects' });
    expect(next.path).toEqual(['projects']);
  });

  it('collapses an open row by toggling the same id', () => {
    const next = phoneMenuReducer({ open: true, path: ['writing'], confirm: null }, { type: 'toggleAt', level: 0, id: 'writing' });
    expect(next.path).toEqual([]);
  });

  it('nested toggleAt builds a two-level path', () => {
    let s: PhoneMenuState = { open: true, path: [], confirm: null };
    s = phoneMenuReducer(s, { type: 'toggleAt', level: 0, id: 'writing' });
    s = phoneMenuReducer(s, { type: 'toggleAt', level: 1, id: 'archive' });
    expect(s.path).toEqual(['writing', 'archive']);
  });

  it('toggling at an outer level trims deeper expansions', () => {
    const s: PhoneMenuState = { open: true, path: ['writing', 'archive'], confirm: null };
    const next = phoneMenuReducer(s, { type: 'toggleAt', level: 0, id: 'projects' });
    expect(next.path).toEqual(['projects']);
  });
});

describe('phoneMenuReducer: collapseFrom', () => {
  it('drops everything at and below the given level', () => {
    const next = phoneMenuReducer(
      { open: true, path: ['writing', 'archive'], confirm: null },
      { type: 'collapseFrom', level: 1 },
    );
    expect(next.path).toEqual(['writing']);
  });

  it('collapseFrom(0) empties the path but keeps the menu open', () => {
    const next = phoneMenuReducer(
      { open: true, path: ['writing'], confirm: null },
      { type: 'collapseFrom', level: 0 },
    );
    expect(next.open).toBe(true);
    expect(next.path).toEqual([]);
  });

  it('is a no-op when the path is shorter than the target level', () => {
    const s: PhoneMenuState = { open: true, path: ['writing'], confirm: null };
    expect(phoneMenuReducer(s, { type: 'collapseFrom', level: 2 })).toBe(s);
  });
});

describe('phoneMenuReducer: confirmPhase / confirmClear', () => {
  const opened = (): PhoneMenuState => ({ open: true, path: [], confirm: null });

  it('confirmPhase sets the confirm on an open panel', () => {
    const next = phoneMenuReducer(opened(), { type: 'confirmPhase', itemId: 'copy-email', phase: 'blinkOn' });
    expect(next.confirm).toEqual({ itemId: 'copy-email', phase: 'blinkOn' });
  });

  it('confirmPhase is a no-op when the panel is closed', () => {
    const next = phoneMenuReducer(initialPhoneMenuState, { type: 'confirmPhase', itemId: 'copy-email', phase: 'done' });
    expect(next).toBe(initialPhoneMenuState);
  });

  it('confirmPhase returns the same state when the confirm already matches', () => {
    const state: PhoneMenuState = { ...opened(), confirm: { itemId: 'copy-email', phase: 'done' } };
    expect(phoneMenuReducer(state, { type: 'confirmPhase', itemId: 'copy-email', phase: 'done' })).toBe(state);
  });

  it('confirmClear removes the confirm', () => {
    const state: PhoneMenuState = { ...opened(), confirm: { itemId: 'copy-email', phase: 'done' } };
    expect(phoneMenuReducer(state, { type: 'confirmClear' }).confirm).toBeNull();
  });

  it('confirmClear is a no-op when no confirm is set', () => {
    const state = opened();
    expect(phoneMenuReducer(state, { type: 'confirmClear' })).toBe(state);
  });

  it('close clears the confirm alongside path and open flag', () => {
    const state: PhoneMenuState = { open: true, path: ['writing'], confirm: { itemId: 'copy-email', phase: 'done' } };
    expect(phoneMenuReducer(state, { type: 'close' })).toEqual(initialPhoneMenuState);
  });
});
