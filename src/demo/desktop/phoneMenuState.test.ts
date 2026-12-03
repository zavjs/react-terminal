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
    const state: PhoneMenuState = { open: true, path: ['writing'] };
    expect(phoneMenuReducer(state, { type: 'open' })).toBe(state);
  });

  it('close() resets to initial', () => {
    const state: PhoneMenuState = { open: true, path: ['writing', 'archive'] };
    expect(phoneMenuReducer(state, { type: 'close' })).toEqual(initialPhoneMenuState);
  });

  it('close() is a no-op when already closed', () => {
    expect(phoneMenuReducer(initialPhoneMenuState, { type: 'close' })).toBe(initialPhoneMenuState);
  });
});

describe('phoneMenuReducer: toggleAt', () => {
  it('sets the path at level 0', () => {
    const next = phoneMenuReducer({ open: true, path: [] }, { type: 'toggleAt', level: 0, id: 'writing' });
    expect(next.path).toEqual(['writing']);
  });

  it('replaces a sibling at the same level (only one open per level)', () => {
    const next = phoneMenuReducer({ open: true, path: ['writing'] }, { type: 'toggleAt', level: 0, id: 'projects' });
    expect(next.path).toEqual(['projects']);
  });

  it('collapses an open row by toggling the same id', () => {
    const next = phoneMenuReducer({ open: true, path: ['writing'] }, { type: 'toggleAt', level: 0, id: 'writing' });
    expect(next.path).toEqual([]);
  });

  it('nested toggleAt builds a two-level path', () => {
    let s: PhoneMenuState = { open: true, path: [] };
    s = phoneMenuReducer(s, { type: 'toggleAt', level: 0, id: 'writing' });
    s = phoneMenuReducer(s, { type: 'toggleAt', level: 1, id: 'archive' });
    expect(s.path).toEqual(['writing', 'archive']);
  });

  it('toggling at an outer level trims deeper expansions', () => {
    const s: PhoneMenuState = { open: true, path: ['writing', 'archive'] };
    const next = phoneMenuReducer(s, { type: 'toggleAt', level: 0, id: 'projects' });
    expect(next.path).toEqual(['projects']);
  });
});

describe('phoneMenuReducer: collapseFrom', () => {
  it('drops everything at and below the given level', () => {
    const next = phoneMenuReducer(
      { open: true, path: ['writing', 'archive'] },
      { type: 'collapseFrom', level: 1 },
    );
    expect(next.path).toEqual(['writing']);
  });

  it('collapseFrom(0) empties the path but keeps the menu open', () => {
    const next = phoneMenuReducer(
      { open: true, path: ['writing'] },
      { type: 'collapseFrom', level: 0 },
    );
    expect(next.open).toBe(true);
    expect(next.path).toEqual([]);
  });

  it('is a no-op when the path is shorter than the target level', () => {
    const s: PhoneMenuState = { open: true, path: ['writing'] };
    expect(phoneMenuReducer(s, { type: 'collapseFrom', level: 2 })).toBe(s);
  });
});
