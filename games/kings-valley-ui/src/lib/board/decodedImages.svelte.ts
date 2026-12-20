// A piece drawn while its image is on the way can stay blank on a phone until something redraws
// it, so pieces and the board join only once their images are ready.

const ready: Record<string, boolean> = $state({})
const asked = new Map<string, HTMLImageElement>()

export function isDecoded(url: string): boolean {
    return ready[url] === true
}

export function decodeImage(url: string, priority: 'high' | 'low' = 'high'): Promise<void> {
    if (typeof Image === 'undefined') return Promise.resolve()
    const known = asked.get(url)
    if (known !== undefined && (priority === 'low' || known.fetchPriority === 'high')) {
        return known.decode().catch(() => {})
    }
    const image = new Image()
    image.fetchPriority = priority
    image.src = url
    asked.set(url, image)
    // An image that cannot be decoded ahead is drawn anyway, as the browser manages.
    const settle = () => {
        ready[url] = true
    }
    return image.decode().then(settle, settle)
}
