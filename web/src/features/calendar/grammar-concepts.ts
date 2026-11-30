// Display names for the backend's grammar concept codes, copied from the curriculum in
// ../sanora/agents/story_designer/curriculum/level_*/grammar_concepts/*.json.
// Codes missing here fall back to a readable version of the code itself.
const GRAMMAR_CONCEPT_NAMES: Record<string, string> = {
  action_verbs: 'Action verbs',
  adjective_locative_case: 'Adjective + locative case',
  combining_two_verbs: 'Combining 2 verbs in a single clause',
  comitative_case: 'Comitative case',
  demonstrative_pronouns: 'Demonstrative pronouns',
  direction_of_movement: 'Direction of movement (towards/static/away)',
  how_many_adjective: 'How many + adjective + thing/people',
  imperative_form: 'Imperative form (positive or negative)',
  locative_cases: 'Locative cases (Inessive, Illative, Elative, Adessive, Allative, Ablative)',
  negative_sentences: 'Negative sentences',
  personal_pronouns: 'Personal pronouns',
  plural: 'Plural',
  possessive_case: 'Possessive case (whose, of what)',
  prepositions_of_place: 'Prepositions of place (in/on)',
  pronoun_have_has: "Personal pronoun + (have/has)/(don't have/has)",
  pronoun_negative_verb: 'Personal pronoun + negative verb',
  simple_past_tense: 'Simple past tense',
  spatial_deixis: 'Spatial deixis and demonstratives',
  specified_number: 'Specified number of things/people',
  subject_object_pronouns: 'Subject and object personal pronouns',
  to_be_verbs: 'To be verbs',
  verb_person_inflection: 'Verb person-inflection',
  where_to_where_from: 'Where to/where/where from',
}

export function grammarConceptName(code: string): string {
  const name = GRAMMAR_CONCEPT_NAMES[code]
  if (name) return name
  const words = code.replace(/_/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}
