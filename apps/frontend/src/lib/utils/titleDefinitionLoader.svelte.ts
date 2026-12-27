import { untrack } from 'svelte'
import type { LibraryService } from '$lib/services/libraryService.svelte.js'

type TitleLibrary = Pick<LibraryService, 'titlesById' | 'loadTitle'>

export class TitleDefinitionLoader {
    loading = $state(false)
    failed = $state(false)
    private seq = 0
    private currentTitleId = ''

    constructor(private readonly library: TitleLibrary) {}

    load(titleId: string): void {
        const seq = ++this.seq
        this.currentTitleId = titleId

        if (!titleId) {
            this.loading = false
            this.failed = false
            return
        }

        if (untrack(() => this.library.titlesById[titleId])) {
            this.loading = false
            this.failed = false
            return
        }

        this.loading = true
        this.failed = false
        void this.library.loadTitle(titleId, { priority: true }).then((definition) => {
            if (this.seq !== seq || this.currentTitleId !== titleId) return
            this.loading = false
            this.failed = !definition
        })
    }

    retry(): void {
        if (!this.currentTitleId || this.loading) return
        this.load(this.currentTitleId)
    }

    reset(): void {
        this.load('')
    }
}
