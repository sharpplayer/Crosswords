export default function ArchiveNotice({ onSignIn }) {
  return (
    <div className="archive-notice">
      <h2>Full puzzle for subscribers</h2>
      <p>This puzzle’s four-week free period has ended. Play the latest weekly puzzle, or register now for member access when subscriptions launch.</p>
      <div>
        <a className="primary-button" href="/">Play the latest weekly</a>
        <button className="share-button" type="button" onClick={onSignIn}>Log in / register</button>
      </div>
    </div>
  )
}
