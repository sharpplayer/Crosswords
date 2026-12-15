export default function PuzzleActions({ showProgress, storageWarning, account, completionOnly = false, children }) {
  return <div className="puzzle-actions">
    {showProgress && <p className="progress-note">{storageWarning
      ? 'Progress cannot be saved on this device right now. Keep this page open to retain your entries.'
      : account ? 'Progress is saved on this device and synced to your account.' : 'Progress is saved on this device. Sign in to sync it across devices.'}</p>}
    {completionOnly && <p className="progress-note">Completed on another device. Retry to play it again.</p>}
    {children}
  </div>
}
