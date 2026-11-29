/** One help topic from the built-in guide (en.json `guide.topics`). */
export interface GuideTopic {
  id: string
  title: string
  /** Space-separated words people use for this topic. */
  keywords: string
  answer: string[]
}

export interface GuideMatch {
  topic: GuideTopic
  related: GuideTopic[]
}

const KEYWORD_SCORE = 3
const TITLE_SCORE = 2
const PREFIX_SCORE = 1
const MIN_PREFIX = 4
const MAX_RELATED = 2

/** Lowercase words without punctuation, accents or simple plural / -ing endings. */
export function guideWords(text: string): string[] {
  return text
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(' ')
    .filter((word) => word.length > 1)
    .map(stem)
}

function stem(word: string): string {
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3)
  if (word.length > 4 && word.endsWith('es') && !word.endsWith('ses')) return word.slice(0, -2)
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  return word
}

function scoreTopic(query: string[], topic: GuideTopic): number {
  const keywords = new Set(guideWords(topic.keywords))
  const title = new Set(guideWords(topic.title))
  let score = 0
  for (const word of query) {
    if (keywords.has(word)) score += KEYWORD_SCORE
    else if (title.has(word)) score += TITLE_SCORE
    else if (
      word.length >= MIN_PREFIX &&
      [...keywords].some(
        (key) => key.length >= MIN_PREFIX && (key.startsWith(word) || word.startsWith(key)),
      )
    )
      score += PREFIX_SCORE
  }
  return score
}

/**
 * Finds the topic that best answers a question, fully on the device.
 * Related topics are the next best matches that score at least half as well.
 */
export function searchGuide(
  question: string,
  topics: GuideTopic[],
  stopWords: string,
): GuideMatch | null {
  const ignored = new Set(guideWords(stopWords))
  const query = [...new Set(guideWords(question))].filter((word) => !ignored.has(word))
  if (query.length === 0) return null

  const ranked = topics
    .map((topic) => ({ topic, score: scoreTopic(query, topic) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
  const best = ranked[0]
  if (!best) return null

  return {
    topic: best.topic,
    related: ranked
      .slice(1)
      .filter(({ score }) => score * 2 >= best.score)
      .slice(0, MAX_RELATED)
      .map(({ topic }) => topic),
  }
}
