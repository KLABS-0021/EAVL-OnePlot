// Saves a file to the user's device.
// - Normally (on your computer or your own website): a standard browser download.
// - Inside a Claude artifact, normal downloads are blocked, so it uses Claude's
//   "downloads" feature instead (you'll be asked to confirm the save).
export async function saveFile(blob, fileName) {
  if (typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function') {
    try {
      const downloads = await window.claude.use('downloads');
      if (downloads) {
        await downloads.save({ filename: fileName, data: blob });
        return;
      }
    } catch (err) {
      if (err && err.code === 'declined') return; // user said no
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const safeName = (s) => (s || 'Untitled').replace(/[^\p{L}\p{N}_\- ]+/gu, '').trim().replace(/\s+/g, '_') || 'Untitled';
