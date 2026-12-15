import { describe, expect, it } from 'vitest'
import en from '@/i18n/en.json'
import { guideWords, searchGuide, type GuideTopic } from './guideSearch'

const topics: GuideTopic[] = Object.entries(en.guide.topics).map(([id, topic]) => ({
  id,
  ...topic,
}))
const ask = (question: string) => searchGuide(question, topics, en.guide.stopWords)?.topic.id

describe('guideWords', () => {
  it('lowercases, drops punctuation and simple endings', () => {
    expect(guideWords('Reminders? Repeating TO-DOS!')).toEqual(['reminder', 'repeat', 'to', 'dos'])
  })
})

describe('searchGuide', () => {
  it.each([
    ['How do I set a reminder?', 'reminders'],
    ['what does the orange border on a task mean', 'priority'],
    ['How do streaks work?', 'streak'],
    ['Can I use it without internet?', 'offline'],
    ['pomodoro timer', 'focus'],
    ['How do I copy a day in my weekly schedule', 'week'],
    ['Is Khmer available?', 'notYet'],
    ['add a new task', 'addTodo'],
    ['what is the daily intention for', 'intention'],
    ['Does the AI send my data to Gemini?', 'aiPlanner'],
  ])('answers "%s" with %s', (question, id) => {
    expect(ask(question)).toBe(id)
  })

  it('returns nothing for stop words or unknown words', () => {
    expect(searchGuide('how do I', topics, en.guide.stopWords)).toBeNull()
    expect(searchGuide('zzzz qqqq', topics, en.guide.stopWords)).toBeNull()
  })

  it('offers at most two related topics that score close to the best', () => {
    const match = searchGuide('repeat reminder time', topics, en.guide.stopWords)
    expect(match?.related.length).toBeLessThanOrEqual(2)
    expect(match?.related.map(({ id }) => id)).not.toContain(match?.topic.id)
  })
})

describe('guide copy', () => {
  it('promises typing a time only where a keyboard can type (time fields open no phone keyboard)', () => {
    const answer = en.guide.topics.reminders.answer.join(' ')
    expect(answer).not.toMatch(/You can still type a time/)
    expect(answer).toMatch(/With a keyboard, you can also type a time\./)
  })
})
