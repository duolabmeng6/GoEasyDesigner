// A candidate confirmation can report keyCode 229 even just after
// compositionend. Let the IME own the keystroke in either case.
export function isComposing(event) {
  return event.isComposing || event.keyCode === 229
}
