import { useDecks } from '../hooks/useDecks';
import { useIsMobile } from '../hooks/useMediaQuery';
import type { ValidationResult } from '../lib/validation';
import { ContextMenu, useMenuState, type MenuItem } from './ContextMenu';
import { Icon } from './Icon';
import { useToast } from './Toast';
import { ValidationStatus } from './ValidationStatus';

interface Props {
  validation: ValidationResult;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onImport: () => void;
  onExport: () => void;
  onShare: () => void;
  onSettings: () => void;
}

/** Schlanke Toolbar (52 px): Deckname, Status, Undo/Redo, Import/Export/Teilen, „…“-Menü. */
export function Toolbar({ validation, sidebarOpen, onToggleSidebar, onImport, onExport, onShare, onSettings }: Props) {
  const { activeDeck, decks, undo, redo, canUndo, canRedo, duplicateDeck, deleteDeck, restoreDecks } = useDecks();
  const mobile = useIsMobile();
  const toast = useToast();
  const menu = useMenuState();

  const items: MenuItem[] = [
    ...(mobile ? [{ label: 'Importieren', icon: 'upload', onSelect: onImport } as MenuItem, { label: 'Exportieren', icon: 'download', onSelect: onExport } as MenuItem, { label: 'Link teilen', icon: 'link', onSelect: onShare } as MenuItem, 'sep' as const] : []),
    { label: 'Deck duplizieren', icon: 'copy', onSelect: () => duplicateDeck(activeDeck.id) },
    { label: 'Einstellungen', icon: 'sliders', onSelect: onSettings },
    'sep',
    { label: 'Deck löschen', icon: 'trash', danger: true, onSelect: () => {
      const snapshot = decks; const name = activeDeck.name;
      deleteDeck(activeDeck.id);
      toast.show(`„${name}“ gelöscht`, { action: { label: 'Rückgängig', run: () => restoreDecks(snapshot) } });
    } },
  ];

  return (
    <header className="toolbar material">
      {!mobile && (
        <button type="button" className="btn btn--icon" onClick={onToggleSidebar} aria-label={sidebarOpen ? 'Seitenleiste einklappen' : 'Seitenleiste ausklappen'} title="Seitenleiste"><Icon name="sidebar" /></button>
      )}
      <h1 className="toolbar__title">{activeDeck.name}</h1>
      <ValidationStatus validation={validation} />
      <span className="toolbar__spacer" />
      <button type="button" className="btn btn--icon" onClick={undo} disabled={!canUndo} aria-label="Rückgängig" title="Rückgängig (Strg+Z)"><Icon name="undo" /></button>
      <button type="button" className="btn btn--icon" onClick={redo} disabled={!canRedo} aria-label="Wiederholen" title="Wiederholen (Strg+Y)"><Icon name="redo" /></button>
      {!mobile && (
        <>
          <span className="toolbar__sep" aria-hidden />
          <button type="button" className="btn btn--icon" onClick={onImport} aria-label="Importieren" title="Importieren"><Icon name="upload" /></button>
          <button type="button" className="btn btn--icon" onClick={onExport} aria-label="Exportieren" title="Exportieren"><Icon name="download" /></button>
          <button type="button" className="btn btn--icon" onClick={onShare} aria-label="Link teilen" title="Link teilen"><Icon name="link" /></button>
        </>
      )}
      <button type="button" className="btn btn--icon" aria-label="Weitere Aktionen" aria-haspopup="menu" title="Mehr"
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); menu.open(r.right - 200, r.bottom + 4); }}><Icon name="more" /></button>
      {menu.at && <ContextMenu at={menu.at} items={items} onClose={menu.close} label="Weitere Aktionen" />}
    </header>
  );
}
