export default function ProgressConflict({ sync }) {
  return <>
    {sync.syncError && <p className="sync-error" role="status">{sync.syncError}</p>}
    {sync.conflict && <div className="progress-conflict-backdrop">
      <section className="progress-conflict" role="dialog" aria-modal="true" aria-labelledby="progress-conflict-title">
        <h2 id="progress-conflict-title">Newer progress is available from another device</h2>
        <p>Use newer progress to replace the entries on this device. Keep my progress to replace the saved account copy with this device’s entries.</p>
        <div className="action-buttons">
          <button className="primary-button" type="button" onClick={sync.useNewer}>Use newer progress</button>
          <button type="button" onClick={sync.keepMine}>Keep my progress</button>
        </div>
      </section>
    </div>}
  </>
}
