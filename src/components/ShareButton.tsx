import { useEffect, useRef, useState } from 'react';
import { useDecks } from '../hooks/useDecks';
import { formatDeckList } from '../lib/deckParser';
import { encodeShare, shareUrl } from '../lib/share';

const LONG_URL = 8000;

export function ShareButton({ onError, autoStart = false }: { onError: (msg: string | null) => void; autoStart?: boolean }) {
  const { activeDeck } = useDecks();
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const create = async () => {
    onError(null);
    try {
      const token = await encodeShare({ v: 1, n: activeDeck.name, f: activeDeck.format, t: formatDeckList(activeDeck, true) });
      const link = shareUrl(`${location.origin}${location.pathname}`, token);
      setUrl(link);
      try {
        await navigator.clipboard.writeText(link);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      } catch { /* Link bleibt im Feld sichtbar */ }
    } catch {
      onError('Dein Browser unterstützt die Komprimierung für Links nicht. Nutze stattdessen den Text-Export.');
    }
  };

  const started = useRef(false);
  useEffect(() => { if (autoStart && !started.current) { started.current = true; void create(); } });

  return (
    <>
      <button type="button" className="btn" onClick={create}>{copied ? 'Link kopiert ✓' : 'Link teilen'}</button>
      {url && (
        <div className="sharelink">
          <input readOnly value={url} aria-label="Teilen-Link" onFocus={(e) => e.currentTarget.select()} />
          <p className="muted small">
            {url.length} Zeichen. Der Link enthält die Deckliste (nach dem „#“, wird nie an einen Server gesendet).
            {url.length > LONG_URL && ' Achtung: sehr lang, manche Chat-Dienste kürzen solche Links.'}
          </p>
        </div>
      )}
    </>
  );
}
