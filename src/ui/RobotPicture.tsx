/** A friendly robot, drawn for this app. Decorative. */
export function RobotPicture() {
  return (
    <svg className="robot" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 7v9M6 32v10M58 32v10" />
      <circle cx="32" cy="6" r="3.5" />
      <rect className="robot-head" x="11" y="16" width="42" height="38" rx="10" />
      <rect className="robot-face" x="18" y="24" width="28" height="15" rx="7" />
      <circle className="robot-eye" cx="26" cy="31.5" r="3" />
      <circle className="robot-eye" cx="38" cy="31.5" r="3" />
      <path d="M25 46.5q7 4 14 0" />
    </svg>
  );
}
