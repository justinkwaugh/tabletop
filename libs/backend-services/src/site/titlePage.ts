import {
    canDiscoverTitle,
    descriptionParagraphs,
    type GameCatalogEntry,
    type GameMetadata
} from '@tabletop/common'
import { escapeMarkup } from './escapeMarkup.js'
import { siteUrl } from './siteUrl.js'

export const TITLE_PAGE_PREFIX = '/library/'
export const SITEMAP_PATH = '/sitemap.xml'

const PAGE_SITE_NAME = 'Board Together'
const PUBLIC_SITE_PATHS = ['/', '/about', '/pay-it-forward']
const NO_SCRIPT_STYLE =
    'max-width:720px;margin:0 auto;padding:32px 20px;color:#d1d5db;font:16px/1.6 system-ui,sans-serif'

export function isPublicTitle(title: GameCatalogEntry): boolean {
    return canDiscoverTitle(title.metadata, [])
}

export function titlePagePath(titleId: string): string {
    return `${TITLE_PAGE_PREFIX}${titleId}`
}

export function titlePageHtml(
    shell: string,
    title: GameCatalogEntry,
    frontendHost: string
): string {
    return insertBefore(
        insertBefore(shell, '</head>', titleHeadTags(title, frontendHost)),
        '</body>',
        noScriptTitleText(title)
    )
}

export function sitemapXml(titles: GameCatalogEntry[], frontendHost: string): string {
    const paths = [...PUBLIC_SITE_PATHS, ...titles.map((title) => titlePagePath(title.id))]
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...paths.map(
            (path) => `<url><loc>${escapeMarkup(siteUrl(path, frontendHost))}</loc></url>`
        ),
        '</urlset>',
        ''
    ].join('\n')
}

function insertBefore(html: string, closingTag: string, addition: string): string {
    const index = html.lastIndexOf(closingTag)
    if (index < 0) throw new Error(`The site page has no ${closingTag}`)
    return `${html.slice(0, index)}${addition}\n${html.slice(index)}`
}

function titleHeadTags(title: GameCatalogEntry, frontendHost: string): string {
    const { name, description } = title.metadata
    const pageTitle = `${name}: Play Online Free | ${PAGE_SITE_NAME}`
    const pageDescription = `Play ${name} online with friends, free, at your own pace. ${firstSentence(description)}`
    const pageUrl = siteUrl(titlePagePath(title.id), frontendHost)
    return [
        `<title>${escapeMarkup(pageTitle)}</title>`,
        metaTag('name', 'description', pageDescription),
        `<link rel="canonical" href="${escapeMarkup(pageUrl)}" />`,
        metaTag('property', 'og:site_name', PAGE_SITE_NAME),
        metaTag('property', 'og:type', 'website'),
        metaTag('property', 'og:url', pageUrl),
        metaTag('property', 'og:title', pageTitle),
        metaTag('property', 'og:description', pageDescription),
        metaTag('property', 'og:image', siteUrl(title.thumbnailUrl, frontendHost)),
        metaTag('name', 'twitter:card', 'summary_large_image')
    ].join('\n')
}

function metaTag(attribute: 'name' | 'property', key: string, content: string): string {
    return `<meta ${attribute}="${key}" content="${escapeMarkup(content)}" />`
}

function noScriptTitleText(title: GameCatalogEntry): string {
    const { metadata } = title
    const paragraphs = descriptionParagraphs(metadata).map((line) => `<p>${escapeMarkup(line)}</p>`)
    return [
        `<noscript><div style="${NO_SCRIPT_STYLE}">`,
        `<h1>${escapeMarkup(metadata.name)}</h1>`,
        `<p>${escapeMarkup(`${playerCountText(metadata)} · ${metadata.year}`)}</p>`,
        `<p>${escapeMarkup(`Designed by ${metadata.designer}`)}</p>`,
        ...paragraphs,
        '<p><a href="/signup">Sign up to play free</a></p>',
        '</div></noscript>'
    ].join('\n')
}

function playerCountText(metadata: GameMetadata): string {
    if (metadata.maxPlayers !== metadata.minPlayers) {
        return `${metadata.minPlayers}–${metadata.maxPlayers} players`
    }
    return metadata.minPlayers === 1 ? '1 player' : `${metadata.minPlayers} players`
}

function firstSentence(text: string): string {
    return text.trim().split(/(?<=[.!?])\s/, 1)[0]
}
