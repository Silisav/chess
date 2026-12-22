/** Easier to read aloud and to copy than twelve digits in a row. */
const inGroups = (code: string) => code.match(/\d{1,4}/g)?.join(' ') ?? code;

/** A code to be typed somewhere else. */
export function FamilyCode({ label, code }: { label: string; code: string }) {
  return (
    <p className="family-code">
      <span>{label}</span>
      <strong>{inGroups(code)}</strong>
    </p>
  );
}
