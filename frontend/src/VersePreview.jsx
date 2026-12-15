import { useEffect, useRef } from 'react'

export function clueCitation(clue) {
  const referencePattern = '((?:[1-3]\\s*)?[a-z]+(?:\\s+[a-z]+)*\\.?\\s+\\d{1,3}:\\d{1,3}(?:\\s*[-–]\\s*(?:\\d{1,3}:)?\\d{1,3})?)'
  const match = clue?.match(new RegExp(`\\(${referencePattern}(?:,?\\s+([a-z][a-z0-9-]{1,11}))?\\)\\s*$`, 'i'))
    || clue?.match(new RegExp(`^\\s*${referencePattern}(?:,?\\s+([a-z][a-z0-9-]{1,11}))?\\s*$`, 'i'))
  if (!match) return null
  return {
    label: match[0].trim(),
    reference: match[1].replace(/\s*[-–]\s*/g, '-').replace(/\s+/g, ' '),
    version: match[2]?.toUpperCase() || 'NIV',
    clueText: clue.slice(0, match.index),
  }
}

function widgetDocument(reference, version, url) {
  // Only the restricted reference and version from clueCitation are interpolated.
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' https://www.biblegateway.com; style-src 'unsafe-inline' https://www.biblegateway.com; img-src https://www.biblegateway.com">
  <style>
    body { margin: 0; }
    .bibleref { position: absolute; clip-path: inset(50%); }
    .bg_popup.bg_popup-outer {
      box-sizing: border-box;
      left: 6px !important;
      top: 6px !important;
      width: calc(100% - 12px);
      max-width: 362px;
    }
  </style>
</head>
<body>
  <a class="bibleref" data-bibleref="${reference}" href="${url.replaceAll('&', '&amp;')}" tabindex="-1" aria-hidden="true">${reference}</a>
  <script src="https://www.biblegateway.com/public/link-to-us/tooltips/bglinks.js"></script>
  <script>
    if (window.BGLinks) {
      BGLinks.host = 'www.biblegateway.com';
      BGLinks.version = '${version}';
      BGLinks.clickTooltip = true;
      BGLinks.linkVerses();
      const anchor = document.querySelector('.bibleref');
      anchor.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
      });
      anchor.click();
    }
  </script>
</body>
</html>`
}

export default function VersePreview({ citation, onClose }) {
  const dialog = useRef(null)
  const { reference, version } = citation
  const url = `https://www.biblegateway.com/passage/?${new URLSearchParams({ search: reference, version })}`
  const supported = version === 'NIV' || version === 'KJV'

  useEffect(() => {
    dialog.current.showModal()
  }, [])

  return <dialog ref={dialog} className="completion-dialog verse-preview" aria-labelledby="verse-preview-title" onClose={onClose}>
    <h2 id="verse-preview-title">{reference} ({version})</h2>
    {supported && <iframe title={`${reference} in ${version} on Bible Gateway`} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={widgetDocument(reference, version, url)} />}
    <div className="verse-preview-actions">
      <a href={url} target="_blank" rel="noreferrer">Open on Bible Gateway</a>
      <form method="dialog"><button className="share-button" type="submit" autoFocus>Close</button></form>
    </div>
  </dialog>
}
