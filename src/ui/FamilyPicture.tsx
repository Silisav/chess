/** Two tablets that smile at each other, drawn for this app. Decorative. */
export function FamilyPicture() {
  return (
    <svg className="robot" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M22 14c6-6 14-6 20 0M27.500 19c3-2.500 6-2.500 9 0" />
      {[3, 35].map((x) => (
        <g key={x} transform={`translate(${x} 24)`}>
          <rect className="robot-head" width="26" height="34" rx="6" />
          <rect className="robot-face" x="5" y="6" width="16" height="20" rx="3" />
          <circle className="robot-eye" cx="10" cy="13" r="2" />
          <circle className="robot-eye" cx="16" cy="13" r="2" />
          <path d="M9.500 19q3.500 3 7 0" />
        </g>
      ))}
    </svg>
  );
}
