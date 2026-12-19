import type { TutorAnnotation } from './types'
import { parseGlosses, parsePrompt } from './prompt-text'

describe('parseGlosses', () => {
  it('turns a bracketed English gloss into a glossed word', () => {
    expect(parseGlosses('Kuulet kuiskauksen (a whisper) puhelimesta.')).toEqual([
      { kind: 'text', text: 'Kuulet ' },
      { kind: 'term', word: 'kuiskauksen', gloss: 'a whisper' },
      { kind: 'text', text: ' puhelimesta.' },
    ])
  })

  it('handles glosses next to each other and at the end', () => {
    expect(parseGlosses('lukitun (locked) laatikon (drawer)')).toEqual([
      { kind: 'term', word: 'lukitun', gloss: 'locked' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'laatikon', gloss: 'drawer' },
    ])
  })

  it('leaves text without glosses alone', () => {
    expect(parseGlosses('Laatikko aukeaa hitaasti.')).toEqual([{ kind: 'text', text: 'Laatikko aukeaa hitaasti.' }])
  })
})

describe('parsePrompt', () => {
  it('splits off the closing question', () => {
    const { narrative, question } = parsePrompt('Kuulet äänen: ”Löysin avaimen.” Katsot alas. Otatko avaimen ja avaatko laatikon (drawer)?')
    expect(narrative).toEqual([{ kind: 'text', text: 'Kuulet äänen: ”Löysin avaimen.” Katsot alas.' }])
    expect(question).toEqual([
      { kind: 'text', text: 'Otatko avaimen ja avaatko ' },
      { kind: 'term', word: 'laatikon', gloss: 'drawer' },
      { kind: 'text', text: '?' },
    ])
  })

  it('finds the question after a quoted question', () => {
    expect(parsePrompt('Hän sanoo: ”Tiedätkö, mitä avain avaa?” Mitä vastaat hänelle?').question).toEqual([
      { kind: 'text', text: 'Mitä vastaat hänelle?' },
    ])
  })

  it('takes the final sentence as the question even without a question mark', () => {
    expect(parsePrompt('Laatikko aukeaa. Kerro, mitä teet.').question).toEqual([{ kind: 'text', text: 'Kerro, mitä teet.' }])
  })

  it('has no question when the prompt is a single sentence', () => {
    expect(parsePrompt('Mitä teet?').question).toBeNull()
  })

  it('does not split inside a gloss', () => {
    const { question } = parsePrompt('Ovi aukeaa. Sanotko (Do you say?) hei?')
    expect(question).toEqual([
      { kind: 'term', word: 'Sanotko', gloss: 'Do you say?' },
      { kind: 'text', text: ' hei?' },
    ])
  })
})

describe('parseGlosses with phrases', () => {
  const glossed = (text: string) =>
    parseGlosses(text).flatMap((segment) => (segment.kind === 'term' ? [[segment.word, segment.gloss]] : []))

  it('covers as many words as the gloss translates', () => {
    expect(
      glossed(
        'Näet tumman varjon (dark shadow) liikkuvan lasisaarella (on the glass island), kun kello soi, ja huomaat ruosteisen metallilaatikon (rusted metal box) kivillä lähellä veden rajaa (water\'s edge). Soudatko (Do you row) lähemmäs (closer) saarta katsomaan, mitä laatikon sisällä (inside the box) on?',
      ),
    ).toEqual([
      ['tumman varjon', 'dark shadow'],
      ['lasisaarella', 'on the glass island'],
      ['ruosteisen metallilaatikon', 'rusted metal box'],
      ['veden rajaa', "water's edge"],
      ['Soudatko', 'Do you row'],
      ['lähemmäs', 'closer'],
      ['laatikon sisällä', 'inside the box'],
    ])
  })

  it('keeps the text around a phrase intact', () => {
    expect(parseGlosses('Näet tumman varjon (dark shadow) nyt.')).toEqual([
      { kind: 'text', text: 'Näet ' },
      { kind: 'term', word: 'tumman varjon', gloss: 'dark shadow' },
      { kind: 'text', text: ' nyt.' },
    ])
  })

  it('leaves brackets with no word before them as written', () => {
    expect(parseGlosses('(hiljaa) Näet.')).toEqual([{ kind: 'text', text: '(hiljaa) Näet.' }])
  })
})

describe('annotated messages', () => {
  const message = 'Mies ojentaa sinulle kirjeen. Avaatko sen?'
  const annotations = [
    { start: 0, end: 4, english: 'man', kind: 'gloss' },
    { start: 5, end: 12, english: 'hands', kind: 'help' },
    { start: 13, end: 20, english: 'to you', kind: 'gloss' },
    { start: 21, end: 28, english: 'the letter', kind: 'gloss' },
    { start: 30, end: 37, english: 'do you open', kind: 'gloss' },
    { start: 38, end: 41, english: 'it', kind: 'gloss' },
  ] satisfies TutorAnnotation[]

  it('slices the text at its annotations, showing help under the word and glosses on tap', () => {
    expect(parseGlosses(message, annotations)).toEqual([
      { kind: 'term', word: 'Mies', translation: 'man' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'ojentaa', gloss: 'hands' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'sinulle', translation: 'to you' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'kirjeen', translation: 'the letter' },
      { kind: 'text', text: '. ' },
      { kind: 'term', word: 'Avaatko', translation: 'do you open' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'sen', translation: 'it' },
      { kind: 'text', text: '?' },
    ])
  })

  it('splits off the final sentence and moves its annotations with it', () => {
    const { narrative, question } = parsePrompt(message, annotations)
    expect(narrative.at(-1)).toEqual({ kind: 'text', text: '.' })
    expect(question).toEqual([
      { kind: 'term', word: 'Avaatko', translation: 'do you open' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'sen', translation: 'it' },
      { kind: 'text', text: '?' },
    ])
  })

  it('finds the question after a quoted sentence', () => {
    const quoted = 'Hän sanoo: ”Lähde nyt.” Lähdetkö?'
    const { narrative, question } = parsePrompt(quoted, [{ start: 24, end: 32, english: 'do you leave', kind: 'gloss' }])
    expect(narrative).toEqual([{ kind: 'text', text: 'Hän sanoo: ”Lähde nyt.”' }])
    expect(question).toEqual([
      { kind: 'term', word: 'Lähdetkö', translation: 'do you leave' },
      { kind: 'text', text: '?' },
    ])
  })

  it('has no question when the prompt is a single sentence', () => {
    const { narrative, question } = parsePrompt('Avaatko sen?', [{ start: 0, end: 7, english: 'do you open', kind: 'gloss' }])
    expect(question).toBeNull()
    expect(narrative[0]).toEqual({ kind: 'term', word: 'Avaatko', translation: 'do you open' })
  })

  it('keeps words translated together as one term', () => {
    expect(
      parseGlosses('Minulla on avain.', [
        { start: 0, end: 10, english: 'I have', kind: 'help' },
        { start: 11, end: 16, english: 'a key', kind: 'gloss' },
      ]),
    ).toEqual([
      { kind: 'term', word: 'Minulla on', gloss: 'I have' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'avain', translation: 'a key' },
      { kind: 'text', text: '.' },
    ])
  })

  it('reads no inline glosses into a plain message without annotations', () => {
    expect(parseGlosses('Ovi on auki (vähän).', [])).toEqual([{ kind: 'text', text: 'Ovi on auki (vähän).' }])
  })

  it('skips annotations that overlap or fall outside the text', () => {
    expect(
      parseGlosses('Avaatko sen?', [
        { start: 0, end: 7, english: 'do you open', kind: 'gloss' },
        { start: 5, end: 11, english: 'overlaps', kind: 'gloss' },
        { start: 8, end: 40, english: 'too long', kind: 'gloss' },
      ]),
    ).toEqual([
      { kind: 'term', word: 'Avaatko', translation: 'do you open' },
      { kind: 'text', text: ' sen?' },
    ])
  })
})

describe('parseGlosses with [[translations]]', () => {
  const message =
    'Arthur[[Arthur]] istuutuu[[sits down]](sits down) ja[[and]] näkee[[sees]] tyhjän[[empty]] kupin[[cup]]—mutta[[but]] nyt[[now]] reunassa[[on the rim]](on the rim) on[[there is]] kiinni[[stuck]](stuck) pieni[[small]] lappu[[note]]. Otatko[[do you pick up]](do you pick up) lapun[[the note]] lukeaksesi[[to read]](to read), mitä[[what]] siinä[[it]] lukee[[says]]?'

  it('gives every word its translation and keeps glosses for the hard ones', () => {
    expect(parseGlosses('Arthur[[Arthur]] istuutuu[[sits down]](sits down) ja[[and]] näkee[[sees]] kupin[[cup]]—mutta[[but]] nyt[[now]].')).toEqual([
      { kind: 'term', word: 'Arthur', translation: 'Arthur' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'istuutuu', translation: 'sits down', gloss: 'sits down' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'ja', translation: 'and' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'näkee', translation: 'sees' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'kupin', translation: 'cup' },
      { kind: 'text', text: '—' },
      { kind: 'term', word: 'mutta', translation: 'but' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'nyt', translation: 'now' },
      { kind: 'text', text: '.' },
    ])
  })

  it('takes everything since the last marker as the phrase', () => {
    expect(parseGlosses('lähellä[[near]] veden rajaa[[the water\'s edge]].')).toEqual([
      { kind: 'term', word: 'lähellä', translation: 'near' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'veden rajaa', translation: "the water's edge" },
      { kind: 'text', text: '.' },
    ])
  })

  it('keeps quotes and punctuation outside the words', () => {
    expect(parseGlosses(': ”Löysin[[I found]] avaimen[[the key]].”')).toEqual([
      { kind: 'text', text: ': ”' },
      { kind: 'term', word: 'Löysin', translation: 'I found' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'avaimen', translation: 'the key' },
      { kind: 'text', text: '.”' },
    ])
  })

  it('splits off the final sentence as the question', () => {
    const { narrative, question } = parsePrompt(message)
    const words = (segments: ReturnType<typeof parseGlosses>) => segments.flatMap((s) => (s.kind === 'term' ? [s.word] : []))
    expect(words(narrative).at(-1)).toBe('lappu')
    expect(words(question!)).toEqual(['Otatko', 'lapun', 'lukeaksesi', 'mitä', 'siinä', 'lukee'])
    expect(question!.at(-1)).toEqual({ kind: 'text', text: '?' })
  })

  it('does not split on punctuation inside a translation', () => {
    expect(parsePrompt('Hän[[he]] sanoo[[says]]: hei[[hi!]]. Mitä[[what]] teet[[do you do?]]?').question).toEqual([
      { kind: 'term', word: 'Mitä', translation: 'what' },
      { kind: 'text', text: ' ' },
      { kind: 'term', word: 'teet', translation: 'do you do?' },
      { kind: 'text', text: '?' },
    ])
  })
})
