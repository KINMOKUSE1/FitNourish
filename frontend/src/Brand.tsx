export function Brand() {
  return (
    <span className="brand-lockup" aria-label="FitNourish">
      <svg
        className="brand-symbol"
        width="34"
        height="32"
        viewBox="0 0 40 34"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M17 3H40L35 11H21L10 31H0L13 8C14 5 15 4 17 3Z"
          fill="currentColor"
        />
        <path
          d="M22 15H33L28.5 23H24L19.5 31H10.5L19 16.5C19.5 15.5 20.5 15 22 15Z"
          fill="currentColor"
        />
      </svg>
      <span className="brand-wordmark">FitNourish</span>
    </span>
  );
}
