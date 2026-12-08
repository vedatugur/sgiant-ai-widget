/**
 * IS THE PHONE'S KEYBOARD UP? The visual viewport is what the keyboard
 * leaves; the question is what to measure it against. `window.innerHeight`
 * was the answer until iOS Safari began shrinking it WITH the keyboard
 * (measured on iOS 27.2: both read 384 of 714), which made the difference
 * zero and the page was never held: Safari panned it up and the header left
 * the screen. The layout viewport (`documentElement.clientHeight`) does not
 * shrink there, so it is the measure; the larger of the two covers a browser
 * where either one is the stable one. A pinch-zoom shrinks the visual
 * viewport too, so its scale is taken out.
 */
export function keyboardUp(vv: { height: number; scale?: number }, slack: number): boolean {
  const full = Math.max(document.documentElement.clientHeight, window.innerHeight);
  return full - vv.height * (vv.scale || 1) > slack;
}
