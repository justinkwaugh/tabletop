// A WebP file without the sRGB colour profile Chromium's canvas writes into it: an image with no
// profile is shown as sRGB anyway, so the profile is 456 bytes the board need not load.
export function withoutProfile(bytes) {
    if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
        throw new Error('Not a WebP file')
    }
    const chunks = []
    for (let at = 12; at < bytes.length;) {
        const size = bytes.readUInt32LE(at + 4)
        const end = at + 8 + size + (size % 2)
        chunks.push({ type: bytes.toString('ascii', at, at + 4), bytes: bytes.subarray(at, end) })
        at = end
    }
    const kept = chunks
        .filter((chunk) => chunk.type !== 'ICCP')
        .map((chunk) => {
            if (chunk.type !== 'VP8X') return chunk.bytes
            // The extended header's flags say a profile follows; clear that bit.
            const header = Buffer.from(chunk.bytes)
            header[8] &= ~0x20
            return header
        })
    const body = Buffer.concat([Buffer.from('WEBP', 'ascii'), ...kept])
    const head = Buffer.alloc(8)
    head.write('RIFF', 0, 'ascii')
    head.writeUInt32LE(body.length, 4)
    return Buffer.concat([head, body])
}
