// Bible Gateway book abbreviations, with Phlm retained for the familiar
// unambiguous distinction from Phil (Philippians).
const books = {
  Gen: ['Genesis', 'Ge'], Exod: ['Exodus', 'Ex'], Lev: ['Leviticus'], Num: ['Numbers'],
  Deut: ['Deuteronomy'], Josh: ['Joshua'], Judg: ['Judges'], Ruth: [],
  '1 Sam': ['1 Samuel'], '2 Sam': ['2 Samuel'], '1 Kgs': ['1 Kings'], '2 Kgs': ['2 Kings'],
  '1 Chr': ['1 Chronicles', '1 Chron'], '2 Chr': ['2 Chronicles', '2 Chron'],
  Ezra: [], Neh: ['Nehemiah'], Esth: ['Esther', 'Est', 'Es'], Job: [],
  Ps: ['Psalm', 'Psalms', 'Psa'], Prov: ['Proverbs', 'Pr', 'Pro'],
  Eccl: ['Ecclesiastes', 'Ecc'], Song: ['Song of Solomon', 'Song of Songs', 'Song'],
  Isa: ['Isaiah'], Jer: ['Jeremiah'], Lam: ['Lamentations'], Ezek: ['Ezekiel'],
  Dan: ['Daniel'], Hos: ['Hosea'], Joel: [], Amos: [], Obad: ['Obadiah'],
  Jonah: [], Mic: ['Micah'], Nah: ['Nahum'], Hab: ['Habakkuk'],
  Zeph: ['Zephaniah'], Hag: ['Haggai'], Zech: ['Zechariah'], Mal: ['Malachi'],
  Matt: ['Matthew', 'Mat'], Mark: [], Luke: [], John: [], Acts: [], Rom: ['Romans'],
  '1 Cor': ['1 Corinthians'], '2 Cor': ['2 Corinthians'], Gal: ['Galatians'],
  Eph: ['Ephesians'], Phil: ['Philippians', 'Php'], Col: ['Colossians'],
  '1 Thess': ['1 Thessalonians'], '2 Thess': ['2 Thessalonians'],
  '1 Tim': ['1 Timothy'], '2 Tim': ['2 Timothy'], Titus: [],
  Phlm: ['Philemon', 'Phile'], Heb: ['Hebrews'], Jas: ['James'],
  '1 Pet': ['1 Peter'], '2 Pet': ['2 Peter'],
  '1 John': [], '2 John': [], '3 John': [], Jude: [], Rev: ['Revelation'],
}

const aliases = new Map(Object.entries(books).flatMap(([standard, names]) =>
  [standard, ...names].map(name => [name.toLowerCase(), standard])))

export function standardizeBracketedReferences(clue) {
  const unknown = []
  const text = clue.replace(/\(([^()]*)\)/g, (whole, content) => {
    const match = content.match(/^\s*((?:[1-3]\s*)?[A-Za-z]+(?:\s+[A-Za-z]+)*)\.?\s+(\d{1,3}:\d{1,3}(?:\s*[-–]\s*(?:\d{1,3}:)?\d{1,3})?)(\s*,?\s*[A-Za-z][A-Za-z0-9-]*)?\s*$/)
    if (!match) {
      return whole
    }
    const book = aliases.get(match[1].replace(/\s+/g, ' ').trim().toLowerCase())
    if (!book) {
      unknown.push(match[1])
      return whole
    }
    const range = match[2].replace(/\s*[-–]\s*/g, '-')
    const version = match[3]?.trim().replace(/^,\s*/, '').toUpperCase()
    return `(${book} ${range}${version ? `, ${version}` : ''})`
  })
  return { text, unknown }
}
