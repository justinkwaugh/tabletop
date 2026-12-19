import { readFile } from 'node:fs/promises'

export class FrontendShell {
    private loaded?: { version: string; html: Promise<string> }

    constructor(private readonly shellPath: (version: string) => string) {}

    async html(version: string): Promise<string> {
        if (this.loaded?.version !== version) {
            const html = readFile(this.shellPath(version), 'utf8').catch((cause: unknown) => {
                throw new Error(`Frontend ${version} has no site page to serve`, { cause })
            })
            this.loaded = { version, html }
            html.catch(() => {
                if (this.loaded?.html === html) this.loaded = undefined
            })
        }
        return this.loaded.html
    }
}
