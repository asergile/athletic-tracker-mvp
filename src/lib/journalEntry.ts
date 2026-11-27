/**
 * Journal entry display helpers (Phase 6a).
 *
 * The workout-processing prompt returns a small markdown subset: headings,
 * bullets, bold and paragraphs. parseJournalMarkdown turns that subset into
 * plain data that <JournalEntry> renders as React elements. Nothing here is
 * ever treated as HTML: anything outside the subset stays literal text, and
 * React escapes it on screen.
 */

export type JournalSpan = { kind: 'text' | 'bold'; text: string }

export type JournalBlock =
  | { type: 'heading'; level: 1 | 2 | 3; spans: JournalSpan[] }
  | { type: 'bullet'; spans: JournalSpan[] }
  | { type: 'paragraph'; spans: JournalSpan[] }

export type AnalysisView = 'entry' | 'rejected' | 'failed' | 'none'

const HEADING_RE = /^(#{1,3})\s+(.*)$/
const BULLET_RE = /^[-*•]\s+(.*)$/

const isLetter = (ch: string): boolean => ch.toLowerCase() !== ch.toUpperCase()
const hasLower = (s: string): boolean => s.split('').some(ch => isLetter(ch) && ch === ch.toLowerCase())
const hasUpper = (s: string): boolean => s.split('').some(ch => isLetter(ch) && ch === ch.toUpperCase())

/**
 * All-caps headings from the prompt ("WARM-UP (1,200 yds total)") shown in
 * sentence case ("Warm-up (1,200 yds total)"). Only the text outside
 * parentheses decides: if it has no lowercase letter, it is lowercased and its
 * first letter capitalised; bracketed parts are kept exactly as written.
 * Headings written in normal case are left alone.
 */
export function sentenceCaseHeading(heading: string): string {
  const parts = heading.split(/(\([^)]*\))/)
  const outside = parts.filter(p => !p.startsWith('(')).join('')
  if (hasLower(outside) || !hasUpper(outside)) return heading

  let capitalised = false
  return parts
    .map(part => {
      if (part.startsWith('(')) return part
      const lower = part.toLowerCase()
      if (capitalised) return lower
      const i = lower.split('').findIndex(isLetter)
      if (i === -1) return lower
      capitalised = true
      return lower.slice(0, i) + lower.charAt(i).toUpperCase() + lower.slice(i + 1)
    })
    .join('')
}

/** `**x**` becomes bold; an unmatched or empty `**` stays literal. */
export function parseInline(text: string): JournalSpan[] {
  const spans: JournalSpan[] = []
  let rest = text
  let plain = ''
  while (rest.length > 0) {
    const open = rest.indexOf('**')
    if (open === -1) break
    const close = rest.indexOf('**', open + 2)
    if (close === -1) break
    const inner = rest.slice(open + 2, close)
    if (inner.trim() === '') {
      plain += rest.slice(0, close + 2)
      rest = rest.slice(close + 2)
      continue
    }
    plain += rest.slice(0, open)
    if (plain) spans.push({ kind: 'text', text: plain })
    plain = ''
    spans.push({ kind: 'bold', text: inner })
    rest = rest.slice(close + 2)
  }
  plain += rest
  if (plain) spans.push({ kind: 'text', text: plain })
  return spans
}

export function parseJournalMarkdown(text: string | null | undefined): JournalBlock[] {
  const blocks: JournalBlock[] = []
  const lines = (text ?? '').replace(/\r\n?/g, '\n').split('\n')
  let paragraph: string[] = []

  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: 'paragraph', spans: parseInline(paragraph.join(' ')) })
      paragraph = []
    }
  }

  for (const raw of lines) {
    const line = raw.trim()
    if (line === '') {
      flush()
      continue
    }
    const heading = HEADING_RE.exec(line)
    if (heading && heading[2].trim() !== '') {
      flush()
      const level = heading[1].length as 1 | 2 | 3
      blocks.push({ type: 'heading', level, spans: parseInline(sentenceCaseHeading(heading[2].trim())) })
      continue
    }
    const bullet = BULLET_RE.exec(line)
    if (bullet && bullet[1].trim() !== '') {
      flush()
      blocks.push({ type: 'bullet', spans: parseInline(bullet[1].trim()) })
      continue
    }
    paragraph.push(line)
  }
  flush()
  return blocks
}

/**
 * False for no note, and for the failure text older uploads stored in
 * voice_transcription ("[Voice note recorded at …] - Transcription failed: …"
 * and "[No speech detected]"). Those rows display as "no voice note yet".
 */
export function isRealVoiceNote(transcription: string | null | undefined): boolean {
  if (typeof transcription !== 'string') return false
  const t = transcription.trim()
  if (t === '') return false
  if (t === '[No speech detected]') return false
  if (t.startsWith('[Voice note recorded at') && t.includes('Transcription failed')) return false
  return true
}

/** Which state the Journal entry card shows for a stored workout_analysis. */
export function analysisView(analysis: unknown): AnalysisView {
  if (!analysis || typeof analysis !== 'object') return 'none'
  const a = analysis as { analysisType?: unknown; error?: unknown; markdownAnalysis?: unknown }
  if (a.analysisType === 'rejected') return 'rejected'
  if (a.analysisType === 'fallback' || a.error) return 'failed'
  if (typeof a.markdownAnalysis === 'string' && a.markdownAnalysis.trim() !== '') return 'entry'
  return 'none'
}
