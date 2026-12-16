/**
 * Makes Enter on a physical keyboard submit the search.
 *
 * YouTube types letters into the search box but leaves its highlight on the
 * on-screen keyboard, so Enter would press the highlighted key (usually "A").
 * Remote "OK" sends the same event, so we only take over right after typing;
 * once the highlight has been moved, Enter presses the highlighted key again.
 */

const MODIFIER_KEYS = ['Shift', 'Control', 'Alt', 'AltGraph', 'Meta'];

/** On-screen keyboard that received the last key press, if it was typed text. */
let typedInto: Element | null = null;
let swallowEnter = false;

function pressSearchKey(keyboard: Element) {
  // Labels are localized, but the search key is always last in this row.
  const keys = keyboard.querySelectorAll(
    '[idomkey="special-key-list"] yt-keyboard-key'
  );
  const searchKey = keys[keys.length - 1];
  if (!searchKey) return false;

  // YouTube ignores `click()`, it only listens for these.
  for (const type of ['mousedown', 'mouseup']) {
    searchKey.dispatchEvent(
      new MouseEvent(type, { bubbles: true, cancelable: true })
    );
  }
  return true;
}

function handleKey(evt: KeyboardEvent) {
  // YouTube dispatches its own fake key events for clicks and color buttons.
  if (!evt.isTrusted) return;

  if (evt.keyCode === 13) {
    if (evt.type === 'keydown' && typedInto) {
      swallowEnter = pressSearchKey(typedInto);
      typedInto = null;
    }

    // Also covers repeats and keyup, which would otherwise hit the new focus.
    if (swallowEnter) {
      evt.preventDefault();
      evt.stopImmediatePropagation();
    }
    if (evt.type === 'keyup') swallowEnter = false;
    return;
  }

  if (evt.type !== 'keydown' || MODIFIER_KEYS.includes(evt.key)) return;

  const isTyping = evt.key?.length === 1 || evt.key === 'Backspace';
  typedInto =
    isTyping && evt.target instanceof Element
      ? evt.target.closest('ytlr-search-keyboard')
      : null;
}

window.addEventListener('keydown', handleKey, true);
window.addEventListener('keyup', handleKey, true);
