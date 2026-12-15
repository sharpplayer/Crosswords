import { useRef, useState } from 'react'

export default function usePuzzleStorage() {
  const [storageWarning, setStorageWarning] = useState(false)
  const failedKeys = useRef(new Set())

  function saveProgress(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value))
      failedKeys.current.delete(key)
    } catch {
      failedKeys.current.add(key)
    }
    setStorageWarning(failedKeys.current.size > 0)
  }

  return { storageWarning, saveProgress }
}
