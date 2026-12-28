import { useRef, useState } from 'react'

export default function usePuzzleStorage() {
  const [storageWarning, setStorageWarning] = useState(false)
  const failedKeys = useRef(new Set())

  function saveProgress(key, value) {
    try {
      const serialized = JSON.stringify(value)
      if (localStorage.getItem(key) !== serialized) {
        localStorage.setItem(key, serialized)
        localStorage.setItem(`${key}:updatedAt`, new Date().toISOString())
      } else if (!localStorage.getItem(`${key}:updatedAt`)) {
        localStorage.setItem(`${key}:updatedAt`, new Date().toISOString())
      }
      failedKeys.current.delete(key)
    } catch {
      failedKeys.current.add(key)
    }
    setStorageWarning(failedKeys.current.size > 0)
  }

  return { storageWarning, saveProgress }
}
