import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', '..', '..')
const post = join(root, '_posts/2016-05-29-Indeks.md')

const source = readFileSync(post, 'utf8')
const [front] = source.match(/^---\n[\s\S]*?\n---\n\n/)
const lines = source.split('\n').filter(line => line.startsWith('| ') && !line.startsWith('| ---'))
const cellsOf = row => row.slice(2, -2).split(' | ')
const columns = [0, 1, 2].map(c => lines.map(cellsOf).map(cells => cells[c]).filter(cell => cell.trim()))
if (columns.some(column => column.some(cell => !cell.trim()))) throw new Error('unexpected empty cell')

// Split a column into letter groups: [['A', [terms...]], ...]
const groupsOf = column => {
  const groups = []
  for (const cell of column) {
    const letter = /^\*\*([A-Z])\*\*$/.exec(cell)
    if (letter) groups.push([letter[1], []])
    else {
      if (!groups.length) throw new Error('term before the first letter')
      groups[groups.length - 1][1].push(cell)
    }
  }
  return groups
}
const columnsGroups = columns.map(groupsOf)
for (const groups of columnsGroups) {
  console.log('column letters:', groups.map(([letter, terms]) => `${letter}(${terms.length})`).join(' '))
}
const letters = columnsGroups.flat().map(([letter]) => letter)
if (letters.join('') !== 'ABCDEFGHIJLMNOPQRSTVY') throw new Error(`unexpected letter sequence: ${letters.join('')}`)

const flat = new Map(columnsGroups.flat().map(([letter, terms]) => [letter, terms]))
const layout = [['A', 'B', 'C', 'D'], ['E', 'F', 'G', 'H', 'I', 'J', 'L', 'M'], ['N', 'O', 'P', 'Q', 'R', 'S', 'T', 'V', 'Y']]
const newColumns = layout.map(lettersOfColumn =>
  lettersOfColumn.flatMap(letter => [`**${letter}**`, ...flat.get(letter)]))

const rows = []
for (let i = 0; i < Math.max(...newColumns.map(column => column.length)); i++) {
  rows.push(`| ${newColumns[0][i] ?? ''} | ${newColumns[1][i] ?? ''} | ${newColumns[2][i] ?? ''} |`)
}
writeFileSync(post, front + `|   |   |   |\n| --- | --- | --- |\n` + rows.join('\n') + '\n')
console.log('new column lengths:', newColumns.map(column => column.length).join(' / '))
