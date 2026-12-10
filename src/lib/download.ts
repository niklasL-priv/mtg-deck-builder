/** Löst den Browser-Download einer Textdatei aus. */
export function downloadText(filename: string, text: string, mime = 'text/plain'): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const safeFilename = (name: string, fallback = 'deck') => name.replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '') || fallback;
