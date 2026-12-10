/** Manakosten als kleine Symbole (nie als Flächenfarbe). `{R}{1}` → ● mit Buchstabe/Zahl. */
export function ManaCost({ cost }: { cost: string }) {
  const syms = [...cost.matchAll(/\{([^}]+)\}/g)].map((m) => m[1] ?? '');
  if (syms.length === 0) return null;
  return (
    <span className="manacost" role="img" aria-label={`Manakosten ${syms.join(' ')}`}>
      {syms.map((s, i) => {
        const color = /^[WUBRGC]$/.test(s) ? s : /^[WUBRG]\/[WUBRG]/.test(s) || /^2\/[WUBRG]$/.test(s) ? (s.slice(-1)) : 'X';
        return <span key={i} className={`mana mana--${color}`} aria-hidden="true">{s.replace('/', '').slice(0, 2)}</span>;
      })}
    </span>
  );
}
