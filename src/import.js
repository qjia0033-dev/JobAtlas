import { pdfToText, docxToText, parseResume } from './core/resume-parse.js'
import { resumeItems } from './core/resume.js'
import { redact } from './core/redact.js'
import { pdfModule, workerModule, maps } from 'embedded-pdf'
const moduleUrl = (code) => URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
class CharacterMaps {
  async fetch({ name }) {
    if (!Object.hasOwn(maps, name)) throw Error('PDF 字体映射不可用。')
    return { cMapData: Uint8Array.from(atob(maps[name]), (v) => v.charCodeAt(0)), isCompressed: true }
  }
}
let pdf
async function documentText(file) {
  const bytes = await file.arrayBuffer()
  if (/\.txt$/i.test(file.name)) return new TextDecoder('utf8', { fatal: true }).decode(bytes)
  if (/\.docx$/i.test(file.name)) return docxToText(bytes)
  if (!/\.pdf$/i.test(file.name)) throw Error('请选择 PDF、DOCX 或 TXT 文件。')
  if (!pdf) {
    pdf = await import(moduleUrl(pdfModule))
    pdf.GlobalWorkerOptions.workerSrc = moduleUrl(workerModule)
  }
  // Some embedded CJK fonts encode common characters as Kangxi radicals.
  const text = await pdfToText(new Uint8Array(bytes), pdf, CharacterMaps)
  return text.replace(/[\u2f00-\u2fdf]/gu, (c) => c.normalize('NFKC'))
}
export async function readFile(file) {
  if (!file.size || file.size > 10 * 1024 * 1024) throw Error('请选择不超过 10 MB 的非空文件。')
  let timer
  try {
    const raw = await Promise.race([
      documentText(file),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('文档解析超时。')), 30000)
      }),
    ])
    if (raw.trim().length < 20) throw Error('未读到足够的文字。扫描件请先转成文字。')
    const parsed = parseResume(raw)
    const facts = resumeItems(parsed)
    return {
      raw: redact(raw),
      experiences: facts.map((f) => redact(f.title + '｜' + f.text.replaceAll('\n', ' '))).join('\n'),
    }
  } finally {
    clearTimeout(timer)
  }
}
