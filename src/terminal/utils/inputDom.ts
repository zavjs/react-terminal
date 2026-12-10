/** Replace the text of a `contenteditable` element and collapse the caret
 *  to the end. Used by completion, history nav, submit-and-clear, and
 *  programmatic `run()` replays — any path that writes into the shell
 *  input without going through user keystrokes. */
export const setInputText = (el: HTMLElement, text: string): void => {
  el.textContent = text;
  const range = document.createRange();
  const sel = window.getSelection();
  range.selectNodeContents(el);
  range.collapse(false);
  sel?.removeAllRanges();
  sel?.addRange(range);
};
