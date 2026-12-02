import { render, screen } from '@testing-library/react'
import { Markdown } from './markdown'

// Typical of what the tutor writes in a clarification answer.
const answer = `It's part of a pattern called **verb government** (*rektio*).

### 1. Why *näyttämästä*? (-masta / -mästä)
The ending **-masta** means "from doing":

* \`**kieltäytyä**\` (to refuse): *Kieltäydyn syömästä.* (I refuse to eat.)
* **lakata** (to stop): *Sade lakkasi **satamasta**.*
  (The rain stopped.)

---

1. Start with the stem: \`näyttä-\`
2. Add the infinitive marker \`-mä-\`

* *Näytän **avaimen**.* = I will show the key. $\\rightarrow$ accusative
Second line`

describe('Markdown', () => {
  it('renders headings, rules, lists, emphasis and code instead of showing the markup', () => {
    const { container } = render(<Markdown text={answer} />)

    expect(container).not.toHaveTextContent(/\*|###|`|\$|\\rightarrow/)
    expect(screen.getByRole('heading', { level: 4, name: /^1\. Why näyttämästä\?/ })).toBeInTheDocument()
    expect(container.querySelector('hr')).toBeInTheDocument()

    expect(screen.getByText('verb government', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.getByText('rektio', { selector: 'em' })).toBeInTheDocument()
    // Bold inside italic, and emphasis inside backticks.
    expect(screen.getByText('satamasta', { selector: 'em strong' })).toBeInTheDocument()
    expect(screen.getByText('kieltäytyä', { selector: 'code' })).toHaveClass('font-extrabold')
    expect(screen.getByText('-mä-', { selector: 'code' })).toBeInTheDocument()

    const bullets = container.querySelectorAll('ul > li')
    expect(bullets).toHaveLength(3)
    // An indented line carries on the item above it.
    expect(bullets[1]).toHaveTextContent('Sade lakkasi satamasta. (The rain stopped.)')
    const numbered = container.querySelectorAll('ol > li')
    expect(numbered).toHaveLength(2)
    expect(numbered[0]).toHaveTextContent('Start with the stem: näyttä-')

    expect(bullets[2]).toHaveTextContent('Näytän avaimen. = I will show the key. → accusative')
  })

  it('keeps line breaks within a paragraph and shows stray asterisks as they are', () => {
    const { container } = render(<Markdown text={'First line\nSecond line\n\n2 * 3 = 6 and *unclosed'} />)
    const [first, second] = container.querySelectorAll('p')
    expect(first.querySelector('br')).toBeInTheDocument()
    expect(first).toHaveTextContent('First lineSecond line')
    expect(second).toHaveTextContent('2 * 3 = 6 and *unclosed')
  })

  it('nests indented bullets under their parent', () => {
    const { container } = render(<Markdown text={'* Parent\n  * Child one\n  * Child two\n* Sibling'} />)
    const top = container.querySelectorAll(':scope > div > ul > li')
    expect(top).toHaveLength(2)
    expect(top[0].querySelectorAll('ul > li')).toHaveLength(2)
  })
})
