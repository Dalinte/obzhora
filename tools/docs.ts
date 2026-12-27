// Собирает docs/CONTENT.md из src/content. Ядро игры дописывает сюда свои таблицы.
import { writeFileSync } from 'node:fs'

export function section(title: string, head: string[], rows: (string | number)[][]) {
  return `## ${title} (${rows.length})\n\n| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}\n`
}

export const write = (name: string, parts: string[]) =>
  writeFileSync('docs/CONTENT.md', `# ${name}: содержимое\n\nФайл собран командой \`npm run docs\`, руками не правится.\n\n${parts.join('\n')}`)
