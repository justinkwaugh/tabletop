export const CardArtRetries = 3
export const CardArtRetryDelayMs = 600

// A fresh query makes the browser ask again rather than reuse the failure.
export function retriedArt(url: string, attempt: number): string {
    if (attempt === 0) {
        return url
    }
    return `${url}${url.includes('?') ? '&' : '?'}retry=${attempt}`
}

const fetched = new Set<string>()

function fetchArt(url: string, attempt: number) {
    const image = new Image()
    image.onerror = () => {
        if (attempt < CardArtRetries) {
            setTimeout(() => fetchArt(url, attempt + 1), CardArtRetryDelayMs * (attempt + 1))
        }
    }
    image.src = retriedArt(url, attempt)
}

// Puts faces in the browser's cache before a hand first shows them. The images are not kept, so
// nothing stays decoded.
export function prefetchCardArt(urls: Iterable<string>) {
    for (const url of urls) {
        if (!fetched.has(url)) {
            fetched.add(url)
            fetchArt(url, 0)
        }
    }
}
