/** Rechtlicher Hinweis (Scryfall, Wizards of the Coast Fan Content Policy). */
export function Legal({ className = '' }: { className?: string }) {
  return (
    <footer className={`legal ${className}`}>
      <p>
        Kartendaten, Preise und Bilder von <a href="https://scryfall.com" target="_blank" rel="noopener noreferrer">Scryfall</a>.
        Scryfall wird nicht von Wizards of the Coast unterstützt oder betrieben. Preise: Cardmarket über Scryfall, ohne Gewähr.
      </p>
      <p>
        Inoffizieller Fan-Content gemäß der{' '}
        <a href="https://company.wizards.com/en/legal/fancontentpolicy" target="_blank" rel="noopener noreferrer">Fan Content Policy</a>.
        Nicht von Wizards of the Coast genehmigt oder unterstützt. Teile der verwendeten Materialien sind Eigentum von
        Wizards of the Coast. ©Wizards of the Coast LLC.
      </p>
    </footer>
  );
}
