import type { DailyHistoryResponse, DailyTutorResponse, NarrationResponse, TutorAnnotation } from '@/features/episode/types'
import { calendarResponse } from './calendar-api'

/** A real `initialize` response, from the backend. */
export const initializeResponse: DailyTutorResponse = {
  message:
    'Näet tumman varjon (dark shadow) liikkuvan lasisaarella (on the glass island), kun kello soi taas kovaa, ja huomaat ruosteisen metallilaatikon (rusted metal box) kivillä lähellä veden rajaa (water\'s edge). Soudatko (Do you row) lähemmäs (closer) saarta katsomaan, mitä laatikon sisällä (inside the box) on?',
  message_en:
    "You see a dark shadow move across the glass island as the bell rings loud again, and you notice a rusted metal box sitting on the rocks near the water's edge. Do you row closer to the island to see what is inside the box?",
  hints: [
    { finnish: 'soutaa', english: 'to row' },
    { finnish: 'lähemmäs', english: 'closer' },
    { finnish: 'tutkia', english: 'to investigate' },
    { finnish: 'saari', english: 'island' },
  ],
  current_story_state: 1,
  total_story_states: 63,
  story_complete: false,
  response_review: null,
  session_id: 'a9df9bf916f149f5a02548b04d2b3f41',
}

/** Annotations for `words` (`[word, english, kind?]`, in order) placed in `message` as the backend places them. */
function annotate(message: string, words: [string, string, TutorAnnotation['kind']?][]): TutorAnnotation[] {
  let cursor = 0
  return words.map(([word, english, kind = 'gloss']) => {
    const start = message.indexOf(word, cursor)
    if (start < 0) throw new Error(`"${word}" is not in the message`)
    cursor = start + word.length
    return { start, end: cursor, english, kind }
  })
}

const annotatedMessage =
  'Arthur istuutuu ja näkee tyhjän kupin. Siinä lukee: "Lähde nyt." Otatko lapun?'

/** `initialize` in the current format: plain Finnish, with the English for its words as annotations. */
export const annotatedResponse: DailyTutorResponse = {
  ...initializeResponse,
  message: annotatedMessage,
  message_en: 'Arthur sits down and sees an empty cup. It says: "Leave now." Do you pick up the note?',
  annotations: annotate(annotatedMessage, [
    ['istuutuu', 'sits down', 'help'],
    ['näkee', 'sees'],
    ['tyhjän', 'empty'],
    ['kupin', 'cup'],
    ['Siinä', 'in it'],
    ['lukee', 'says'],
    ['Lähde', 'leave', 'help'],
    ['nyt', 'now'],
    ['Otatko', 'do you pick up', 'help'],
    ['lapun', 'the note'],
  ]),
}

/** `message` in the older inline format: every word translated in `[[ ]]`, hard ones also glossed in brackets. */
export const translatedMessage =
  'Arthur[[Arthur]] istuutuu[[sits down]](sits down) ja[[and]] näkee[[sees]] tyhjän[[empty]] kupin[[cup]]—mutta[[but]] nyt[[now]] reunassa[[on the rim]](on the rim) on[[there is]] kiinni[[stuck]](stuck) pieni[[small]] lappu[[note]]. Otatko[[do you pick up]](do you pick up) lapun[[the note]] lukeaksesi[[to read]](to read), mitä[[what]] siinä[[it]] lukee[[says]]?'

/** The stored ID of the learner's message in `historyResponse`. */
export const historyMessageId = 'c0ffee11d00d4e5f8a9b0c1d2e3f4a5b'

/** The ID `continue` gives the learner's message, by default. */
export const continueMessageId = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'

/** A real `history` response: the opening scene, the learner's reply, and the tutor's review and next scene. */
export const historyResponse: DailyHistoryResponse = {
  session_id: 'a2a77a4f56c9489cad14bb8e2fa8de10',
  messages: [
    {
      role: 'tutor',
      created_at: '2026-11-29T15:36:11.287066Z',
      tutor_response: {
        message:
          'Arthur palaa[[returns]] (returns) tuolilleen[[to his chair]] (to his chair) ja näkee[[sees]] tyhjän[[empty]] kupin[[cup]]—mutta[[but]] nyt[[now]] sen[[its]] reunassa[[on its rim]] (on the rim) on kiinni[[attached]] (stuck) pieni[[small]] lappu[[note]] (note). Otatko[[do you pick up]] (do you pick up) lapun[[the note]] lukeaksesi[[to read]] (in order to read) sen[[it]]?',
        message_en:
          'Arthur returns to his chair and sees the empty cup—but now there is a small note stuck to its rim. Do you pick up the note to read it?',
        hints: [
          { finnish: 'ottaa', english: 'to take' },
          { finnish: 'lappu', english: 'note' },
          { finnish: 'lukea', english: 'to read' },
          { finnish: 'nostaa', english: 'to lift' },
        ],
        current_story_state: 1,
        total_story_states: 25,
        story_complete: false,
        response_review: null,
      },
    },
    { role: 'user', created_at: '2026-11-29T15:38:22.564933Z', message_id: historyMessageId, message: 'Otan viestin ja luen sen' },
    {
      role: 'tutor',
      created_at: '2026-11-29T15:39:02.863008Z',
      tutor_response: {
        message:
          'Sinä luet[[read]] lapun[[the note]] (the note) kupissa[[on the cup]]. Siinä[[in it]] lukee[[says]]: \\"Lähde[[leave]] (leave) nyt[[now]]. Minä tiedän[[know]], missä[[where]] sinä olet[[are]].\\" Kätesi[[your hands]] (your hands) tärisevät[[shake]] (are shaking), kun[[as]] pidät[[you hold]] paperia[[the paper]]. Menetkö[[do you go]] keittiöön[[to the kitchen]] (to the kitchen) etsimään[[to find]] (to look for) jotakuta[[someone]] (someone), joka[[who]] voi[[can]] auttaa[[help]]?',
        message_en:
          'You read the note on the cup. It says: "Leave now. I know where you are." Your hands shake as you hold the paper. Do you go to the kitchen to find someone who can help?',
        hints: [
          { finnish: 'keittiöön', english: 'to the kitchen' },
          { finnish: 'etsiä', english: 'to find' },
          { finnish: 'apua', english: 'help' },
          { finnish: 'mennä', english: 'to go' },
        ],
        current_story_state: 2,
        total_story_states: 25,
        story_complete: false,
        response_review: {
          translation_en: 'I take the message and read it.',
          feedback: 'Great! Your sentence is completely correct and natural.',
          error_details: null,
        },
      },
    },
  ],
}

/** A real tutor response (now from `advance`) to "Soudan lähemmäs saari", a reply with a mistake. */
export const continueMistakeResponse: DailyTutorResponse = {
  message:
    'Leo soutaa lähemmäs (closer) lasisaarta ja löytää ruostuneen (rusted) metallilaatikon rannalta, samalla kun majakanvartija (lighthouse guard) katsoo ylhäältä (from above). Avaatko laatikon nähdäksesi (to see), mitä sisällä on?',
  message_en:
    'Leo rows closer to the glass island and finds the rusted metal box on the shore, while the lighthouse guard watches from above. Do you open the box to see what is inside?',
  hints: [
    { finnish: 'avata', english: 'to open' },
    { finnish: 'kartta', english: 'map' },
    { finnish: 'tutkia', english: 'to examine' },
    { finnish: 'salaisuus', english: 'secret' },
  ],
  current_story_state: 2,
  total_story_states: 63,
  story_complete: false,
  response_review: {
    translation_en: null,
    feedback: 'Good effort! Your meaning is completely clear. Just check the case ending for the island.',
    error_details: {
      user_mistake: 'Soudan lähemmäs saari',
      corrections: [{ finnish: 'Soudan lähemmäs saarta.', english: 'I row closer to the island.' }],
      explanation:
        'After the word `lähemmäs` (closer to), the noun should be in the partitive case: **saarta** instead of the basic form `saari`.',
    },
  },
  session_id: 'a9df9bf916f149f5a02548b04d2b3f41',
}

export const continueCorrectResponse: DailyTutorResponse = {
  ...continueMistakeResponse,
  response_review: {
    translation_en: 'I row closer to the island.',
    feedback: 'Great job! Your sentence is completely correct and natural.',
    error_details: null,
  },
}

export const continueTwoCorrectionsResponse: DailyTutorResponse = {
  ...continueMistakeResponse,
  response_review: {
    translation_en: null,
    feedback: 'Close! Remember to use the first-person verb form when talking about what you do.',
    error_details: {
      user_mistake: 'Souda lähemmäs',
      corrections: [
        { finnish: 'Soudan lähemmäs.', english: 'I row closer.' },
        { finnish: 'Soudan lähemmäs saarta.', english: 'I row closer to the island.' },
      ],
      explanation: 'When saying what you do (I), add the personal ending -n to the verb stem: `soudan` ("I row"). The form `souda` is a command meaning "Row!".',
    },
  },
}

type Handler = (body: unknown) => Response | Promise<Response>

/** The link `audio` gives a ready message's narration, by default. */
export const narrationUrl = (messageId: string) => `https://audio.example.test/${messageId}.mp3`

/** An `audio` answer for `messageId` in the given state. */
export function narrationResponse(messageId: string, status: NarrationResponse['status'] = 'ready'): NarrationResponse {
  return {
    session_id: initializeResponse.session_id,
    message_id: messageId,
    status,
    audio_url: status === 'ready' ? narrationUrl(messageId) : null,
    expires_at: status === 'ready' ? '2099-01-01T00:00:00Z' : null,
  }
}

/**
 * Answers the calendar with `calendarResponse`, and the story endpoints with
 * the given handlers. By default a turn is `turn` (the minor-mistake sample):
 * `continue` returns its review and `advance` the whole response.
 */
export function mockStoryApi(
  today: string,
  {
    turn = continueMistakeResponse,
    initialize = () => Response.json(initializeResponse),
    continue: continueChat = () => Response.json({ session_id: turn.session_id, response_review: turn.response_review, message_id: continueMessageId }),
    clarify = () => Response.json({ session_id: turn.session_id, answer: 'Because **saarta** is partitive.' }),
    advance = () => Response.json(turn),
    history = () => Response.json(historyResponse),
    xp = () => new Response('Not found', { status: 404 }),
    readAloud = () => new Response('Not found', { status: 404 }),
    audio = (query) => Response.json(narrationResponse(query.get('message_id') ?? '')),
  }: {
    turn?: DailyTutorResponse
    initialize?: Handler
    continue?: Handler
    clarify?: Handler
    advance?: Handler
    history?: (sessionId: string | null) => Response
    /** Not deployed by default, in which case the app shows no level. */
    xp?: () => Response | Promise<Response>
    /** Not deployed by default, in which case reading aloud earns nothing. */
    readAloud?: Handler
    audio?: (query: URLSearchParams) => Response | Promise<Response>
  } = {},
) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input)
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    if (url.endsWith('/api/v1/daily/chat/initialize')) return initialize(body)
    if (url.endsWith('/api/v1/daily/chat/continue')) return continueChat(body)
    if (url.endsWith('/api/v1/daily/chat/advance')) return advance(body)
    if (url.endsWith('/api/v1/daily/chat/read-aloud')) return readAloud(body)
    if (url.endsWith('/api/v1/xp')) return xp()
    if (url.endsWith('/api/v1/daily/chat/clarify')) return clarify(body)
    if (url.includes('/api/v1/daily/chat/history?')) return history(new URL(url).searchParams.get('session_id'))
    if (url.includes('/api/v1/daily/chat/audio?')) return audio(new URL(url).searchParams)
    const month = /calendar\/(\d{4}-\d{2})$/.exec(url)?.[1]
    if (month) return Response.json(calendarResponse(month, today))
    return new Response('Not found', { status: 404 })
  })
}
