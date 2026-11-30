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
