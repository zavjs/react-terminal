// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { setInputText } from './inputDom';

const makeEditable = (initial = ''): HTMLDivElement => {
  const el = document.createElement('div');
  el.contentEditable = 'true';
  el.textContent = initial;
  document.body.appendChild(el);
  return el;
};

describe('setInputText', () => {
  it('replaces the element text content', () => {
    const el = makeEditable('old');
    setInputText(el, 'new');
    expect(el.textContent).toBe('new');
  });

  it('clears the element when passed an empty string', () => {
    const el = makeEditable('old');
    setInputText(el, '');
    expect(el.textContent).toBe('');
  });

  it('collapses the selection to the end of the content', () => {
    const el = makeEditable();
    setInputText(el, 'hello');
    const sel = window.getSelection();
    expect(sel?.rangeCount).toBe(1);
    const range = sel!.getRangeAt(0);
    expect(range.collapsed).toBe(true);
    // The caret sits after the final node: either at the end of the text
    // node or at the end of the element when the text node is absent.
    if (range.endContainer === el) {
      expect(range.endOffset).toBe(el.childNodes.length);
    } else {
      expect(range.endOffset).toBe((range.endContainer.textContent ?? '').length);
    }
  });
});
