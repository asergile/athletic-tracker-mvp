import { describe, it, expect } from 'vitest'
import {
  analysisView,
  isRealVoiceNote,
  JournalBlock,
  parseInline,
  parseJournalMarkdown,
  sentenceCaseHeading
} from '../journalEntry'

const textOf = (block: JournalBlock) => block.spans.map(s => s.text).join('')

// A v3.0 ENDURANCE entry as the prompt returns it
const ENDURANCE_SAMPLE = [
  '## WORKOUT STRUCTURE',
  '### WARM-UP (1,200 yds total)',
  '- 400 swim, 400 kick, 400 pull',
  '### MAIN SET (1,000 yds total)',
  '- **10×100 free @ 1:30:** holding 1:12',
  '### COOL DOWN',
  '- 200 easy',
  '',
  '## PERFORMANCE HIGHLIGHTS',
  '- **Main set:** held 1:12s on all ten',
  '- **Last two 100s:** felt heavy, held the pace anyway',
  '',
  '## WORKOUT METRICS',
  '- **Total Distance/Duration:** 3,200 yards',
  '- **Location/Terrain:** pool',
  '- **Primary Focus:** aerobic',
  '',
  '## TRAINING NOTES',
  '- Last two felt heavy, held the pace anyway',
  '- Shoulder felt fine'
].join('\n')

// A v3.0 REFLECTION entry
const REFLECTION_SAMPLE = [
  '## SESSION NOTES',
  'Practice was rough today; coach had us do a lot of dryland.',
  '',
  '## THOUGHTS & REFLECTIONS',
  '- Felt tired from the start, probably not enough sleep',
  '- Frustrated I couldn\'t keep up with the lane',
  '- Want to get to bed earlier before Thursday\'s meet'
].join('\n')

describe('parseJournalMarkdown', () => {
  it('turns #, ## and ### into heading levels 1-3', () => {
    const blocks = parseJournalMarkdown('# One\n## Two\n### Three')
    expect(blocks.map(b => b.type === 'heading' ? b.level : 0)).toEqual([1, 2, 3])
    expect(blocks.map(textOf)).toEqual(['One', 'Two', 'Three'])
  })

  it('keeps #### and a # without a space as literal text', () => {
    const blocks = parseJournalMarkdown('#### Four\n#nospace')
    expect(blocks).toHaveLength(1)
    expect(blocks[0].type).toBe('paragraph')
    expect(textOf(blocks[0])).toBe('#### Four #nospace')
  })

  it('reads bullets in all three forms', () => {
    const blocks = parseJournalMarkdown('- dash\n* star\n• dot')
    expect(blocks.map(b => b.type)).toEqual(['bullet', 'bullet', 'bullet'])
    expect(blocks.map(textOf)).toEqual(['dash', 'star', 'dot'])
  })

  it('separates paragraphs on blank lines and joins wrapped lines', () => {
    const blocks = parseJournalMarkdown('line one\nline two\n\nsecond para')
    expect(blocks.map(b => b.type)).toEqual(['paragraph', 'paragraph'])
    expect(blocks.map(textOf)).toEqual(['line one line two', 'second para'])
  })

  it('handles CRLF line endings', () => {
    const blocks = parseJournalMarkdown('## HEADING\r\n- item\r\n\r\ntext')
    expect(blocks.map(b => b.type)).toEqual(['heading', 'bullet', 'paragraph'])
    expect(blocks.map(textOf)).toEqual(['Heading', 'item', 'text'])
  })

  it('returns nothing for empty, null or whitespace input', () => {
    expect(parseJournalMarkdown('')).toEqual([])
    expect(parseJournalMarkdown(null)).toEqual([])
    expect(parseJournalMarkdown(undefined)).toEqual([])
    expect(parseJournalMarkdown('  \n\n  ')).toEqual([])
  })

  it('keeps HTML as literal text', () => {
    const script = parseJournalMarkdown('<script>alert(1)</script>')
    expect(script).toEqual([{ type: 'paragraph', spans: [{ kind: 'text', text: '<script>alert(1)</script>' }] }])
    const img = parseJournalMarkdown('- <img src=x onerror=alert(1)>')
    expect(img).toEqual([{ type: 'bullet', spans: [{ kind: 'text', text: '<img src=x onerror=alert(1)>' }] }])
  })

  it('parses the full ENDURANCE sample', () => {
    const blocks = parseJournalMarkdown(ENDURANCE_SAMPLE)
    const headings = blocks.filter(b => b.type === 'heading').map(textOf)
    expect(headings).toEqual([
      'Workout structure',
      'Warm-up (1,200 yds total)',
      'Main set (1,000 yds total)',
      'Cool down',
      'Performance highlights',
      'Workout metrics',
      'Training notes'
    ])
    expect(blocks.filter(b => b.type === 'bullet')).toHaveLength(10)
    const main = blocks.find(b => b.type === 'bullet' && textOf(b).startsWith('10×100'))
    expect(main?.spans).toEqual([
      { kind: 'bold', text: '10×100 free @ 1:30:' },
      { kind: 'text', text: ' holding 1:12' }
    ])
    expect(blocks.some(b => b.spans.some(s => s.text.includes('#') || s.text.includes('**')))).toBe(false)
  })

  it('parses the REFLECTION sample', () => {
    const blocks = parseJournalMarkdown(REFLECTION_SAMPLE)
    expect(blocks.map(b => b.type)).toEqual(['heading', 'paragraph', 'heading', 'bullet', 'bullet', 'bullet'])
    expect(textOf(blocks[0])).toBe('Session notes')
    expect(textOf(blocks[2])).toBe('Thoughts & reflections')
    expect(textOf(blocks[4])).toBe('Frustrated I couldn\'t keep up with the lane')
  })
})

describe('parseInline', () => {
  it('makes **x** bold', () => {
    expect(parseInline('a **b** c')).toEqual([
      { kind: 'text', text: 'a ' },
      { kind: 'bold', text: 'b' },
      { kind: 'text', text: ' c' }
    ])
  })

  it('handles several bold runs', () => {
    expect(parseInline('**a** and **b**').filter(s => s.kind === 'bold').map(s => s.text)).toEqual(['a', 'b'])
  })

  it('keeps an unmatched ** literal', () => {
    expect(parseInline('pace **fast')).toEqual([{ kind: 'text', text: 'pace **fast' }])
    expect(parseInline('**a** then **b')).toEqual([
      { kind: 'bold', text: 'a' },
      { kind: 'text', text: ' then **b' }
    ])
  })

  it('keeps empty bold markers literal', () => {
    expect(parseInline('a **** b')).toEqual([{ kind: 'text', text: 'a **** b' }])
  })
})

describe('sentenceCaseHeading', () => {
  it('sentence-cases all-caps headings', () => {
    expect(sentenceCaseHeading('WORKOUT STRUCTURE')).toBe('Workout structure')
    expect(sentenceCaseHeading('THOUGHTS & REFLECTIONS')).toBe('Thoughts & reflections')
  })

  it('decides on the text outside parentheses and keeps bracketed parts as written', () => {
    expect(sentenceCaseHeading('WARM-UP (1,200 yds total)')).toBe('Warm-up (1,200 yds total)')
    expect(sentenceCaseHeading('MAIN SET (10×100 on the 1:30)')).toBe('Main set (10×100 on the 1:30)')
    expect(sentenceCaseHeading('MAIN SET (1,000 YDS)')).toBe('Main set (1,000 YDS)')
  })

  it('leaves headings with a lowercase letter outside parentheses alone', () => {
    expect(sentenceCaseHeading('Main set (1,000 yds)')).toBe('Main set (1,000 yds)')
    expect(sentenceCaseHeading('Notes from PR day')).toBe('Notes from PR day')
  })

  it('leaves headings with no letters alone', () => {
    expect(sentenceCaseHeading('10 × 100')).toBe('10 × 100')
  })
})

describe('isRealVoiceNote', () => {
  it('is false for no note', () => {
    expect(isRealVoiceNote(null)).toBe(false)
    expect(isRealVoiceNote(undefined)).toBe(false)
    expect(isRealVoiceNote('')).toBe(false)
    expect(isRealVoiceNote('   ')).toBe(false)
  })

  it('is false for stored failure text', () => {
    expect(isRealVoiceNote('[Voice note recorded at 11/2/2026, 7:14:03 PM] - Transcription failed: Upload failed: Bad Request')).toBe(false)
    expect(isRealVoiceNote('[Voice note recorded at 11/2/2026, 7:14:03 PM] - Transcription failed: Transcription timed out')).toBe(false)
    expect(isRealVoiceNote('[No speech detected]')).toBe(false)
    expect(isRealVoiceNote('  [No speech detected]  ')).toBe(false)
  })

  it('is true for a real note', () => {
    expect(isRealVoiceNote('Main set was 10 by 100 free on the 1:30.')).toBe(true)
    expect(isRealVoiceNote('[Voice note recorded at practice] it went well')).toBe(true)
  })
})

describe('analysisView', () => {
  it('is entry for a markdown analysis', () => {
    expect(analysisView({ markdownAnalysis: '## X', analysisType: 'markdown_format' })).toBe('entry')
    expect(analysisView({ markdownAnalysis: '## X' })).toBe('entry')
  })

  it('is rejected for rejected notes, old and new', () => {
    expect(analysisView({ analysisType: 'rejected', rawTranscript: 'nice weather' })).toBe('rejected')
    expect(analysisView({ markdownAnalysis: '# Not a Workout', analysisType: 'rejected', error: 'NO_WORKOUT_DETECTED' })).toBe('rejected')
  })

  it('is failed for fallback and error rows, old and new', () => {
    expect(analysisView({ analysisType: 'fallback' })).toBe('failed')
    expect(analysisView({ markdownAnalysis: '# Workout Analysis Failed', analysisType: 'fallback', error: 'x' })).toBe('failed')
    expect(analysisView({ error: 'Analysis failed' })).toBe('failed')
  })

  it('is none for nothing or an empty analysis', () => {
    expect(analysisView(null)).toBe('none')
    expect(analysisView(undefined)).toBe('none')
    expect(analysisView('text')).toBe('none')
    expect(analysisView({})).toBe('none')
    expect(analysisView({ markdownAnalysis: '   ', analysisType: 'markdown_format' })).toBe('none')
  })
})
