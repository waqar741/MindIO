/** Three lines of a form, and the last becomes a tick. See /brand/make.py. */
export function Logo() {
  return (
    <svg
      aria-hidden="true"
      className="brand-mark"
      viewBox="14 24 74 68"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 32H58" />
      <path d="M20 52H43" />
      <path d="M20 72H34L46 84L82 36" />
    </svg>
  );
}
