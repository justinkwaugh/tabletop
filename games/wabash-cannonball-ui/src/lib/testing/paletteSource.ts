import appCss from '../../app.css?raw'

export { appCss }

/** The title's palette: every `--wc-*` token `src/app.css` declares on `:root`, by name. */
export function declaredTokens(): Map<string, string> {
    const block = /^:root \{([^}]*)\}/m.exec(appCss)
    if (!block) {
        throw new Error('src/app.css declares no palette')
    }
    return new Map(
        [...block[1].matchAll(/^\s*--(wc-[a-z-]+):\s*([^;]+);/gm)].map(([, name, value]) => [
            name,
            value.trim()
        ])
    )
}
