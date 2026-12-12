export interface ClipboardResult {
  ok: boolean;
  error?: string;
}

export async function copyToClipboard(text: string): Promise<ClipboardResult> {
  if (!text) {
    return { ok: false, error: 'There is no text to copy yet.' };
  }

  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return { ok: true };
    } catch {
      // Fall through to selection-based fallback in restricted iframe contexts
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';

    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();

    const succeeded = document.execCommand('copy');
    document.body.removeChild(textarea);

    if (succeeded) {
      return { ok: true };
    }
  } catch {
    // Handled below
  }

  return {
    ok: false,
    error: 'Clipboard access was blocked by the browser. Select the text and press Ctrl/Cmd + C.',
  };
}
