import React from 'react'
import { AnalysisView, JournalBlock, JournalSpan, parseJournalMarkdown } from '@/lib/journalEntry'

/**
 * Renders a journal entry from the prompt's markdown subset as React elements.
 * Never HTML: unknown syntax shows as plain text and React escapes it.
 */

const Spans = ({ spans }: { spans: JournalSpan[] }) => (
  <>
    {spans.map((span, i) =>
      span.kind === 'bold'
        ? <strong key={i} className="font-semibold text-gray-900">{span.text}</strong>
        : <React.Fragment key={i}>{span.text}</React.Fragment>
    )}
  </>
)

const headingClass: Record<1 | 2 | 3, string> = {
  1: 'text-lg font-bold text-gray-900',
  2: 'text-base font-bold text-gray-900',
  3: 'text-sm font-semibold text-gray-800'
}

type Group = { kind: 'block'; block: JournalBlock } | { kind: 'list'; items: JournalBlock[] }

function groupBullets(blocks: JournalBlock[]): Group[] {
  const groups: Group[] = []
  for (const block of blocks) {
    const last = groups[groups.length - 1]
    if (block.type === 'bullet') {
      if (last && last.kind === 'list') last.items.push(block)
      else groups.push({ kind: 'list', items: [block] })
    } else {
      groups.push({ kind: 'block', block })
    }
  }
  return groups
}

export default function JournalEntry({ text }: { text: string }) {
  const groups = groupBullets(parseJournalMarkdown(text))
  return (
    <div className="space-y-2 text-sm leading-relaxed text-gray-700">
      {groups.map((group, i) => {
        if (group.kind === 'list') {
          return (
            <ul key={i} className="list-disc pl-5 space-y-1">
              {group.items.map((item, j) => <li key={j}><Spans spans={item.spans} /></li>)}
            </ul>
          )
        }
        const { block } = group
        if (block.type === 'heading') {
          const Tag = block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5'
          return (
            <Tag key={i} className={`${headingClass[block.level]} ${i > 0 ? 'pt-2' : ''}`}>
              <Spans spans={block.spans} />
            </Tag>
          )
        }
        return <p key={i}><Spans spans={block.spans} /></p>
      })}
    </div>
  )
}

/** Body of the Journal entry card for each state (the card is hidden for 'none'). */
export function JournalEntryBody({ view, text, retryState, onRetry, disabled = false }: {
  view: AnalysisView
  text?: string
  retryState: 'idle' | 'running' | 'failed'
  onRetry: () => void
  disabled?: boolean
}) {
  if (view === 'entry') return <JournalEntry text={text || ''} />
  if (view === 'rejected') {
    return (
      <p className="text-sm text-gray-600">
        This note doesn&apos;t describe a workout, so there&apos;s no breakdown. Your note is saved above.
      </p>
    )
  }
  if (view === 'failed') {
    return (
      <div className="space-y-3">
        <p className="text-sm text-gray-600">
          {retryState === 'failed'
            ? "Still couldn't do it. Try again later."
            : "We couldn't turn this note into a journal entry."}
        </p>
        <button
          onClick={onRetry}
          disabled={retryState === 'running' || disabled}
          className="w-full py-3 px-4 bg-purple-600 text-white rounded-xl font-semibold hover:bg-purple-700 disabled:opacity-50"
        >
          {retryState === 'running' ? 'Trying again\u2026' : 'Try again'}
        </button>
      </div>
    )
  }
  return null
}
