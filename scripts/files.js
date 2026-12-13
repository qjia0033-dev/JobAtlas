import { crc32, deflateRawSync } from 'node:zlib'

// Minimal OpenXML test fixture with a single, compressed main document.
export function wordFixture(text) {
  const name = Buffer.from('word/document.xml')
  const doc = Buffer.from(
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`,
  )
  const compressed = deflateRawSync(doc)
  const header = Buffer.alloc(30)
  header.writeUInt32LE(0x04034b50)
  header.writeUInt16LE(20, 4)
  header.writeUInt16LE(8, 8)
  header.writeUInt32LE(crc32(doc), 14)
  header.writeUInt32LE(compressed.length, 18)
  header.writeUInt32LE(doc.length, 22)
  header.writeUInt16LE(name.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50)
  central.writeUInt16LE(20, 4)
  header.copy(central, 6, 4)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(1, 8)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(central.length + name.length, 12)
  end.writeUInt32LE(header.length + name.length + compressed.length, 16)
  return Buffer.concat([header, name, compressed, central, name, end])
}
