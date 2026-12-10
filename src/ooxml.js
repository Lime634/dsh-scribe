// 最小 OOXML 生成：xlsx / docx。零第三方依赖——插件一直的规矩是"装完就能用"。
//
// 为什么不用现成的库：xlsx/docx 都是 zip + 几个 XML 部件，我们只需要"表格"和"文档"两种
// 最低限度的形状。为这点功能拖一个几 MB 的依赖进来，比直接写 zip 更亏。反过来，
// 自己写也必须能被别人的软件打开——所以测试里用 office_convert/unzip 双重验证。
//
// zip 用 zlib.deflateRawSync，时间戳固定（同一份内容生成两次字节相同，好做快照比对）。

import { deflateRawSync } from 'node:zlib'

// CRC32：zip 的每个条目都要，Node 没现成的
const CRC_TABLE = (() => {
  const t = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()

function crc32(buf) {
  let c = -1
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}

// files: [{name, data(Buffer|string)}] → zip Buffer
export function zip(files) {
  const locals = []
  const centrals = []
  let offset = 0
  // 固定时间：1980-01-01 00:00，避免同内容两次生成字节不同
  const DOS_TIME = 0
  const DOS_DATE = 0x0021
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8')
    const raw = Buffer.isBuffer(f.data) ? f.data : Buffer.from(String(f.data), 'utf8')
    const body = deflateRawSync(raw)
    const sum = crc32(raw)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4) // version needed
    local.writeUInt16LE(0x0800, 6) // utf-8 名字
    local.writeUInt16LE(8, 8) // deflate
    local.writeUInt16LE(DOS_TIME, 10)
    local.writeUInt16LE(DOS_DATE, 12)
    local.writeUInt32LE(sum, 14)
    local.writeUInt32LE(body.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    locals.push(local, name, body)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(8, 10)
    central.writeUInt16LE(DOS_TIME, 12)
    central.writeUInt16LE(DOS_DATE, 14)
    central.writeUInt32LE(sum, 16)
    central.writeUInt32LE(body.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, name)
    offset += local.length + name.length + body.length
  }
  const centralBuf = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(centralBuf.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, centralBuf, end])
}

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

// Excel：列宽按内容给，表头加粗，第一行冻结。值是文本或数字，不写公式——
// 公式要"算出来"得靠 Excel 自己，我们只负责把值摆对。
export function xlsx({ sheet = 'Sheet1', columns = [], rows = [] } = {}) {
  const colName = (i) => {
    let n = i + 1
    let s = ''
    while (n > 0) {
      const m = (n - 1) % 26
      s = String.fromCharCode(65 + m) + s
      n = Math.floor((n - 1) / 26)
    }
    return s
  }
  const cell = (ref, value, style) => {
    if (value === null || value === undefined || value === '') return `<c r="${ref}"${style ? ` s="${style}"` : ''}/>`
    if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${ref}"${style ? ` s="${style}"` : ''}><v>${value}</v></c>`
    return `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${esc(value)}</t></is></c>`
  }
  const head = columns.map((c, i) => cell(`${colName(i)}1`, c, 1)).join('')
  const body = rows
    .map((row, r) => {
      const cells = row.map((v, i) => cell(`${colName(i)}${r + 2}`, v, 2)).join('')
      return `<row r="${r + 2}">${cells}</row>`
    })
    .join('')
  const widths = columns.map((c, i) => {
    // 按表头和前 30 行的最长内容估宽，中文按 2 个字符算
    const lens = [String(c).length * 1.2, ...rows.slice(0, 30).map((r) => String(r[i] ?? '').replace(/[\u4e00-\u9fa5]/g, 'xx').length)]
    const w = Math.min(Math.max(Math.max(...lens) + 2, 8), 60)
    return `<col min="${i + 1}" max="${i + 1}" width="${w.toFixed(1)}" customWidth="1"/>`
  })
  const sheetXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    (widths.length ? `<cols>${widths.join('')}</cols>` : '') +
    `<sheetData><row r="1">${head}</row>${body}</sheetData></worksheet>`
  const styles =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
    `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
    `<borders count="1"><border/></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>` +
    `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  return zip([
    {
      name: '[Content_Types].xml',
      data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
        `</Types>`,
    },
    {
      name: '_rels/.rels',
      data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheets><sheet name="${esc(sheet)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
        `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
        `</Relationships>`,
    },
    { name: 'xl/styles.xml', data: styles },
    { name: 'xl/worksheets/sheet1.xml', data: sheetXml },
  ])
}

// Word：标题 / 小标题 / 段落 / 表格。够表达"策划书 + 验收表"，不做样式细节。
export function docx({ title = '', blocks = [] } = {}) {
  const p = (text, style) =>
    `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`
  // 表格必须有 tblGrid：只给单元格宽度、不给网格，LibreOffice/Word 会把列压成一列，
  // 整张表竖着排下去（第 139 轮实测，第一版就是这么错的）。
  const TOTAL_W = 9026 // A4 去掉左右各 1440 之后的可用宽度（dxa）
  // 列宽按内容给，而不是平均分：七列的平均分会让每列都只剩一条缝，
  // 中文一句话挤成十几行（第 139 轮实测）。
  const weight = (v) => {
    const t = String(v ?? '')
    let w = 0
    for (const ch of t) w += /[\u4e00-\u9fa5]/.test(ch) ? 2 : 1
    return w
  }
  const table = (head, rows) => {
    const cols = Math.max(head.length, 1)
    const sample = rows.slice(0, 12)
    const weights = Array.from({ length: cols }, (_, i) => {
      const vals = [head[i], ...sample.map((r) => r[i])]
      const avg = vals.reduce((s, v) => s + weight(v), 0) / Math.max(vals.length, 1)
      return Math.max(avg, 6)
    })
    // 分宽：先给每列一个下限，剩下的按内容权重分。不能用"按比例算完再把差额塞给最后一列"——
    // 低于下限的列会把差额越垫越大，最后把最后一列压成 80 dxa（第 139 轮实测，第七列直接消失）。
    const MIN = 900
    const total = weights.reduce((a, b) => a + b, 0) || 1
    const base = MIN * cols
    const rest = Math.max(TOTAL_W - base, 0)
    const widths = weights.map((w) => Math.floor(MIN + (rest * w) / total))
    // 取整误差补给最宽的列，保证总和正好等于版心宽
    const drift = TOTAL_W - widths.reduce((a, b) => a + b, 0)
    const widest = widths.indexOf(Math.max(...widths))
    widths[widest] += drift
    const grid = `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`
    const row = (cells, bold) =>
      `<w:tr>${cells
        .map(
          (c, i) =>
            `<w:tc><w:tcPr><w:tcW w:w="${widths[i] ?? widths[0]}" w:type="dxa"/></w:tcPr><w:p><w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${esc(c)}</w:t></w:r></w:p></w:tc>`
        )
        .join('')}</w:tr>`
    return (
      `<w:tbl><w:tblPr><w:tblW w:w="${TOTAL_W}" w:type="dxa"/><w:tblBorders>` +
      `<w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/>` +
      `<w:right w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/>` +
      `</w:tblBorders></w:tblPr>${grid}${row(head, true)}${rows.map((r) => row(r, false)).join('')}</w:tbl>`
    )
  }
  const parts = []
  if (title) parts.push(p(title, 'Title'))
  for (const b of blocks) {
    if (b.kind === 'heading') parts.push(p(b.text, 'Heading1'))
    else if (b.kind === 'sub') parts.push(p(b.text, 'Heading2'))
    else if (b.kind === 'table') parts.push(table(b.head ?? [], b.rows ?? []), p(''))
    else parts.push(p(b.text ?? ''))
  }
  const body =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:body>${parts.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`
  const styles =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="SimSun"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>` +
    `<w:style w:type="paragraph" w:styleId="Title" w:default="0"><w:name w:val="Title"/><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>` +
    `</w:styles>`
  return zip([
    {
      name: '[Content_Types].xml',
      data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
        `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
        `</Types>`,
    },
    {
      name: '_rels/.rels',
      data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
        `</Relationships>`,
    },
    {
      name: 'word/_rels/document.xml.rels',
      data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
        `</Relationships>`,
    },
    { name: 'word/styles.xml', data: styles },
    { name: 'word/document.xml', data: body },
  ])
}
