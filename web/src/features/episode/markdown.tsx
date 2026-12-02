import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * The part of Markdown the tutor's explanations use: headings, `---` rules,
 * bullet and numbered lists (one level of nesting), paragraphs, and inline
 * `code`, **bold** and *italic*. Everything is rendered as React elements, never
 * as HTML. Single line breaks inside a paragraph are kept.
 */
export function Markdown({ text, className }: { text: string; className?: string }) {
  return <div className={cn('flex flex-col gap-2.5', className)}>{renderBlocks(parse(tidy(text)))}</div>
}

/** Models sometimes write LaTeX arrows (`$\rightarrow$`), which would show as raw source. */
function tidy(text: string) {
  return text
    .replace(/\$?\\(?:long)?(?:right|to)arrow\$?/gi, '→')
    .replace(/\$?\\(?:long)?leftarrow\$?/gi, '←')
    .replace(/\r\n?/g, '\n')
}

type Item = { text: string; children: Item[] }
type Block =
  | { type: 'heading'; level: number; text: string }
  | { type: 'rule' }
  | { type: 'list'; ordered: boolean; items: Item[] }
  | { type: 'paragraph'; lines: string[] }

const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/
const LIST_ITEM = /^(\s*)(?:([*+-])|(\d+)[.)])\s+(.*)$/

function parse(text: string): Block[] {
  const blocks: Block[] = []
  let paragraph: string[] = []
  let list: Extract<Block, { type: 'list' }> | undefined
  // The chain of items the current line can nest under, with the indent each was written at.
  let parents: { indent: number; item: Item }[] = []

  const endParagraph = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', lines: paragraph })
    paragraph = []
  }
  const endList = () => {
    list = undefined
    parents = []
  }

  for (const line of text.split('\n')) {
    if (line.trim() === '') {
      endParagraph()
      endList()
      continue
    }
    const item = LIST_ITEM.exec(line)
    if (RULE.test(line)) {
      endParagraph()
      endList()
      blocks.push({ type: 'rule' })
      continue
    }
    const heading = HEADING.exec(line)
    if (heading) {
      endParagraph()
      endList()
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] })
      continue
    }
    if (item) {
      endParagraph()
      const indent = item[1].replace(/\t/g, '    ').length
      const ordered = item[3] != null
      const entry: Item = { text: item[4], children: [] }
      while (parents.length && parents.at(-1)!.indent >= indent) parents.pop()
      const parent = parents.at(-1)?.item
      // A new list starts at the top level when the kind of marker changes.
      if (!list || (!parent && list.ordered !== ordered)) {
        list = { type: 'list', ordered, items: [] }
        blocks.push(list)
        parents = []
      }
      // Nested items are shown as a bullet list of the parent, whatever their marker.
      ;(parent ? parent.children : list.items).push(entry)
      parents.push({ indent, item: entry })
      continue
    }
    if (list && /^\s+/.test(line) && parents.length) {
      // An indented line after a list item carries on that item.
      parents.at(-1)!.item.text += ` ${line.trim()}`
      continue
    }
    endList()
    paragraph.push(line.trim())
  }
  endParagraph()
  return blocks
}

const HEADING_CLASS = 'text-body-md font-extrabold text-text-headline'

function renderBlocks(blocks: Block[]): ReactNode {
  return blocks.map((block, i) => {
    switch (block.type) {
      case 'heading':
        return (
          <h4 key={i} className={cn(HEADING_CLASS, block.level > 2 && 'mt-1 text-label-md tracking-wider text-primary uppercase')}>
            {renderInline(block.text)}
          </h4>
        )
      case 'rule':
        return <hr key={i} className="my-1 border-border-subtle" />
      case 'list':
        return <List key={i} ordered={block.ordered} items={block.items} />
      case 'paragraph':
        return (
          <p key={i}>
            {block.lines.map((line, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {renderInline(line)}
              </span>
            ))}
          </p>
        )
    }
  })
}

function List({ ordered, items }: { ordered: boolean; items: Item[] }) {
  const Tag = ordered ? 'ol' : 'ul'
  return (
    <Tag className={cn('flex flex-col gap-1 pl-5', ordered ? 'list-decimal' : 'list-disc', 'marker:text-primary')}>
      {items.map((item, i) => (
        <li key={i} className="pl-0.5">
          {renderInline(item.text)}
          {item.children.length > 0 && (
            <div className="mt-1">
              <List ordered={false} items={item.children} />
            </div>
          )}
        </li>
      ))}
    </Tag>
  )
}

const CODE_CLASS = 'rounded-sm border border-container-blue-soft bg-container-blue-subtle px-1 font-sans font-semibold text-primary'

/** The index of the `marker` that closes the one opened before `from`, or -1. A single `*` skips over `**` pairs inside it. */
function findClose(text: string, from: number, marker: '*' | '**') {
  if (marker === '**') return text.indexOf('**', from)
  for (let i = from; i < text.length; i++) {
    if (text[i] !== '*') continue
    if (text[i + 1] === '*') i++
    else return text[i - 1] === ' ' ? -1 : i
  }
  return -1
}

function renderInline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  let plain = ''
  const flush = () => {
    if (plain) out.push(plain)
    plain = ''
  }

  for (let i = 0; i < text.length; ) {
    const char = text[i]
    if (char === '`') {
      const end = text.indexOf('`', i + 1)
      if (end > i + 1) {
        flush()
        // The model sometimes puts emphasis inside the backticks (`**word**`): show it as bold code.
        const inner = text.slice(i + 1, end)
        const bold = /^\*\*(.+)\*\*$/.exec(inner) ?? /^\*(.+)\*$/.exec(inner)
        out.push(
          <code key={out.length} lang="fi" className={cn(CODE_CLASS, bold && 'font-extrabold')}>
            {bold ? bold[1] : inner}
          </code>,
        )
        i = end + 1
        continue
      }
    }
    if (char === '*') {
      const marker = text[i + 1] === '*' ? '**' : '*'
      const start = i + marker.length
      const end = start < text.length && text[start] !== ' ' ? findClose(text, start, marker) : -1
      if (end > start) {
        flush()
        const children = renderInline(text.slice(start, end))
        out.push(
          marker === '**' ? (
            <strong key={out.length} className="font-bold text-text-headline">
              {children}
            </strong>
          ) : (
            <em key={out.length}>{children}</em>
          ),
        )
        i = end + marker.length
        continue
      }
    }
    plain += char
    i++
  }
  flush()
  return out
}
