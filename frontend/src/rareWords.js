export function indexBank(words) {
  const lengths = new Map()
  const rare = []
  for (const word of words) {
    if (!lengths.has(word.length)) lengths.set(word.length, [])
    lengths.get(word.length).push(word)
    if (/[QX]/.test(word)) rare.push(word)
  }
  return { lengths, rare }
}
