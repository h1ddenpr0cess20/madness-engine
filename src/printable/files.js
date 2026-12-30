/**
 * A solid as a file a slicer opens: 3MF (what Bambu Studio and PrusaSlicer prefer: millimeters said in the file, small,
 * one object) or binary STL (what every slicer opens). Both take { vertices (mm), triangles } as solidify makes them.
 */

/** Binary STL: an 80-byte header, the count, and each triangle's normal and corners in 50 bytes. */
export function toSTL({ vertices: v, triangles: t }, { name = 'madness-engine' } = {}) {
  const T = t.length / 3, bytes = new Uint8Array(84 + 50 * T), view = new DataView(bytes.buffer);
  const header = new TextEncoder().encode(`${name} (mm), made by madness-engine`.slice(0, 80));
  bytes.set(header);
  view.setUint32(80, T, true);
  for (let i = 0, o = 84; i < T; i++, o += 50) {
    const a = 3 * t[3 * i], b = 3 * t[3 * i + 1], c = 3 * t[3 * i + 2];
    const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    [nx, ny, nz, v[a], v[a + 1], v[a + 2], v[b], v[b + 1], v[b + 2], v[c], v[c + 1], v[c + 2]].forEach((x, k) => view.setFloat32(o + 4 * k, x, true));
  }
  return bytes;
}

const escape = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);
const num = (x) => { const r = Math.round(x * 1e4) / 1e4; return Object.is(r, -0) ? '0' : String(r); };

/** The 3MF's model part, as text. */
export function modelXML({ vertices: v, triangles: t }, { name = 'model', color } = {}) {
  const out = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
    ` <metadata name="Title">${escape(name)}</metadata>`,
    ' <metadata name="Application">madness-engine</metadata>',
    ' <resources>',
  ];
  if (color) out.push(`  <basematerials id="2"><base name="${escape(name)}" displaycolor="${escape(color)}"/></basematerials>`);
  out.push(`  <object id="1" name="${escape(name)}" type="model"${color ? ' pid="2" pindex="0"' : ''}>`, '   <mesh>', '    <vertices>');
  for (let i = 0; i < v.length; i += 3) out.push(`     <vertex x="${num(v[i])}" y="${num(v[i + 1])}" z="${num(v[i + 2])}"/>`);
  out.push('    </vertices>', '    <triangles>');
  for (let i = 0; i < t.length; i += 3) out.push(`     <triangle v1="${t[i]}" v2="${t[i + 1]}" v3="${t[i + 2]}"/>`);
  out.push('    </triangles>', '   </mesh>', '  </object>', ' </resources>', ' <build>', '  <item objectid="1"/>', ' </build>', '</model>', '');
  return out.join('\n');
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>
`;
const RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>
`;

/**
 * 3MF: a zip of the model and the two small parts that say what it is. Squeezed (deflate) where the runtime can
 * (`CompressionStream`, in browsers and Node), else stored as it is; `{ squeeze: false }` stores it anyway.
 */
export async function to3MF(solid, { name = 'model', color, squeeze = true } = {}) {
  const enc = new TextEncoder();
  const parts = [['[Content_Types].xml', CONTENT_TYPES], ['_rels/.rels', RELS], ['3D/3dmodel.model', modelXML(solid, { name, color })]];
  const deflate = squeeze && typeof CompressionStream === 'function' ? deflateRaw : null;
  return zip(await Promise.all(parts.map(async ([path, text]) => {
    const data = enc.encode(text), packed = deflate ? await deflate(data) : null;
    return { path, data, packed: packed && packed.length < data.length ? packed : null };
  })));
}

async function deflateRaw(data) {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(data) { let c = 0xffffffff; for (let i = 0; i < data.length; i++) c = CRC[(c ^ data[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

/** A zip archive of { path, data, packed (deflated, or null to store) }, dated 1 Jan 1980 so the same model makes the same file. */
export function zip(files) {
  const enc = new TextEncoder(), local = [], central = [];
  let offset = 0;
  for (const { path, data, packed } of files) {
    const name = enc.encode(path), body = packed ?? data, crc = crc32(data), method = packed ? 8 : 0;
    const head = new Uint8Array(30 + name.length), h = new DataView(head.buffer);
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0, true); h.setUint16(8, method, true);
    h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, body.length, true); h.setUint32(22, data.length, true);
    h.setUint16(26, name.length, true); h.setUint16(28, 0, true); head.set(name, 30);
    const entry = new Uint8Array(46 + name.length), c = new DataView(entry.buffer);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0, true); c.setUint16(10, method, true);
    c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, body.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, name.length, true); c.setUint32(42, offset, true); entry.set(name, 46);
    local.push(head, body); central.push(entry);
    offset += head.length + body.length;
  }
  const size = central.reduce((s, e) => s + e.length, 0), end = new Uint8Array(22), e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, offset, true);
  const out = new Uint8Array(offset + size + 22);
  let o = 0;
  for (const part of [...local, ...central, end]) { out.set(part, o); o += part.length; }
  return out;
}
