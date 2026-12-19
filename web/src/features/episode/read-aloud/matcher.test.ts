import { advance, isAttempt, matchKind, normalizeWord, tokenize } from './matcher'

const expected = ['kahvila', 'on', 'täynnä', 'ihmisiä', 'tarjoilija', 'tulee', 'pöytäsi', 'luo', 'ja', 'hymyilee']

describe('normalising', () => {
  it('lower-cases and drops punctuation', () => {
    expect(normalizeWord('Kahvila,')).toBe('kahvila')
    expect(normalizeWord('juoda?')).toBe('juoda')
    expect(normalizeWord('Ä')).toBe('ä')
  })

  it('splits a transcript into words', () => {
    expect(tokenize('  Kahvila on  täynnä ')).toEqual(['kahvila', 'on', 'täynnä'])
    expect(tokenize('')).toEqual([])
  })
})

describe('matching one word', () => {
  it('accepts the word itself', () => {
    expect(matchKind('kahvila', 'kahvila')).toBe('exact')
  })

  it('does not take a half-said word for the word', () => {
    expect(matchKind('kauppa', 'kaup')).toBeNull()
    expect(matchKind('hymyilee', 'hymy')).toBeNull()
  })

  it('allows a slip, more in a long word', () => {
    expect(matchKind('tarjoilija', 'tarjoilja')).toBe('close')
    expect(matchKind('tarjoilija', 'tarjoileja')).toBe('close')
    expect(matchKind('talossa', 'talosta')).toBe('close')
    expect(matchKind('ihmisiä', 'ihmisia')).toBe('close')
    expect(matchKind('pöytäsi', 'poytasi')).toBe('close')
  })

  it('allows a long sound heard short, or a short one long', () => {
    expect(matchKind('kahvila', 'kahvilaa')).toBe('close')
    expect(matchKind('kahvila', 'kahvilla')).toBe('close')
    expect(matchKind('tulee', 'tule')).toBe('close')
    expect(matchKind('hymyilee', 'hymyile')).toBe('close')
  })

  it('does not take a different word for the word', () => {
    expect(matchKind('talossa', 'kalossa')).toBeNull()
    expect(matchKind('tarjoilija', 'tarjous')).toBeNull()
    expect(matchKind('täynnä', 'tänään')).toBeNull()
  })

  it('allows a word heard without its clitic, which recognisers often drop', () => {
    expect(matchKind('yritätkö', 'yrität')).toBe('close')
    expect(matchKind('minäkin', 'minä')).toBe('close')
    expect(matchKind('onhan', 'onh')).toBeNull()
    // `on` is a word of its own, not `onko` half heard.
    expect(matchKind('onko', 'on')).toBeNull()
    // Only looks like a clitic: `kaup` + `pa` is `kauppa` half said.
    expect(matchKind('kauppa', 'kaup')).toBeNull()
    expect(matchKind('kirkko', 'kirk')).toBeNull()
    // Missing more than a letter, it's half heard.
    expect(matchKind('pöytäsi', 'pöytä')).toBeNull()
  })

  it('wants short words nearly exactly', () => {
    expect(matchKind('luo', 'lue')).toBeNull()
    expect(matchKind('ja', 'jä')).toBe('close')
  })

  it('knows a try from a different word', () => {
    expect(isAttempt('hymyilee', 'hy')).toBe(true)
    expect(isAttempt('hymyilee', 'hymyle')).toBe(true)
    expect(isAttempt('hymyilee', 'haluat')).toBe(false)
    expect(isAttempt('hymyilee', 'kahvila')).toBe(false)
  })
})

describe('moving through the words', () => {
  it('reads a run of words in order', () => {
    const result = advance(expected, 0, ['kahvila', 'on', 'täynnä'], { final: false })
    expect(result.pointer).toBe(3)
    expect(result.committed.map((c) => c.index)).toEqual([0, 1, 2])
  })

  it('ignores half-said tries and counts them, then reads the word when it comes', () => {
    const tries = advance(expected, 4, ['ta', 'tarjoi'], { final: false })
    expect(tries.pointer).toBe(4)
    expect(tries.attempts.map((a) => a.text)).toEqual(['ta', 'tarjoi'])

    const done = advance(expected, 4, ['tarjoilija'], { final: false })
    expect(done.pointer).toBe(5)
  })

  it('is not moved by words it has already seen read', () => {
    // The recogniser sends the whole utterance again as it grows.
    const result = advance(expected, 2, ['kahvila', 'on', 'täynnä'], { final: false })
    expect(result.pointer).toBe(3)
    expect(result.committed.map((c) => c.index)).toEqual([2])
  })

  it('holds a close match until it is final or heard twice', () => {
    const first = advance(expected, 4, ['tarjoilja'], { final: false })
    expect(first.pointer).toBe(4)
    expect(first.pendingClose).toBe('tarjoilja')

    expect(advance(expected, 4, ['tarjoilja'], { final: false, pendingClose: first.pendingClose }).pointer).toBe(5)
    expect(advance(expected, 4, ['tarjoilja'], { final: true }).pointer).toBe(5)
  })

  it('reads a close match heard twice in one phrase', () => {
    // The learner says it again before the recogniser has ended the phrase.
    expect(advance(expected, 4, ['tarjoilja', 'tarjoilja'], { final: false }).pointer).toBe(5)
  })

  it('reads a close match once the recogniser has moved on past it', () => {
    expect(advance(expected, 4, ['tarjoilja', 'tu'], { final: false }).pointer).toBe(5)
  })

  it('says how many heard words the words read used up', () => {
    expect(advance(expected, 0, ['kahvila', 'on', 'täy'], { final: false }).consumed).toBe(2)
    expect(advance(expected, 6, ['pöytä', 'si'], { final: false }).consumed).toBe(2)
  })

  it('reads a word heard without its clitic once the recogniser is sure', () => {
    const question = ['yritätkö', 'uudelleen']
    expect(advance(question, 0, ['yrität'], { final: false }).pointer).toBe(0)
    expect(advance(question, 0, ['yrität'], { final: true }).pointer).toBe(1)
    expect(advance(question, 0, ['yrität', 'kö'], { final: false }).pointer).toBe(1)
  })

  it('takes short words the recogniser dropped as read', () => {
    // `luo ja` not heard; `hymyilee` is.
    const result = advance(expected, 7, ['hymyilee'], { final: false })
    expect(result.pointer).toBe(10)
    expect(result.committed).toEqual([
      { index: 7, assumed: true },
      { index: 8, assumed: true },
      { index: 9, assumed: false },
    ])
  })

  it('reads a word the recogniser heard as two', () => {
    const result = advance(expected, 6, ['pöytä', 'si', 'luo'], { final: false })
    expect(result.pointer).toBe(8)
    expect(result.attempts).toEqual([])
  })

  it('carries on past a word that was not recognised once the next words are heard', () => {
    const result = advance(expected, 4, ['tarjo', 'tulee', 'pöytäsi'], { final: false })
    expect(result.pointer).toBe(7)
    expect(result.missed).toEqual([4])
    expect(result.committed.map((c) => c.index)).toEqual([5, 6])
  })

  it('needs two words in a row to carry on, so one word further on does not move it', () => {
    expect(advance(expected, 4, ['tarjo', 'tulee'], { final: false }).pointer).toBe(4)
  })

  it('takes short words left behind as read, and only long ones as missed', () => {
    const result = advance(expected, 6, ['ja', 'hymyilee'], { final: false })
    expect(result.pointer).toBe(10)
    expect(result.missed).toEqual([6])
    expect(result.committed).toEqual([
      { index: 7, assumed: true },
      { index: 8, assumed: false },
      { index: 9, assumed: false },
    ])
  })

  it('carries on to the last word alone, as nothing comes after it', () => {
    const result = advance(expected, 6, ['hymyilee'], { final: false })
    expect(result.pointer).toBe(10)
    expect(result.missed).toEqual([6])
  })

  it('does not leave more than a few words behind', () => {
    expect(advance(expected, 0, ['tarjoilija', 'tulee'], { final: false }).pointer).toBe(0)
  })

  it('does not skip over a long word', () => {
    const result = advance(expected, 4, ['pöytäsi'], { final: false })
    expect(result.pointer).toBe(4)
  })

  it('does not jump for a short word further on', () => {
    // A stray `ja` while the learner is still on `tarjoilija` must not move the pointer.
    expect(advance(expected, 4, ['ja'], { final: false }).pointer).toBe(4)
  })

  it('stops at the end of the scene', () => {
    const result = advance(expected, 9, ['hymyilee', 'hymyilee'], { final: true })
    expect(result.pointer).toBe(10)
  })
})
