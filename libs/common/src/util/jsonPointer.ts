export function escapePointerSegment(segment: string | number): string {
    const text = String(segment)
    if (!text.includes('~') && !text.includes('/')) return text
    return text.replaceAll('~', '~0').replaceAll('/', '~1')
}

export function unescapePointerSegment(segment: string): string {
    if (!segment.includes('~')) return segment
    return segment.replaceAll('~1', '/').replaceAll('~0', '~')
}
