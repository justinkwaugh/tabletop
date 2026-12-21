import { untrack } from 'svelte'
import type { GameUiDefinition } from '@tabletop/frontend-components'
import type { GameState, HydratedGameState } from '@tabletop/common'
import type { LibraryService } from '$lib/services/libraryService.svelte.js'

type TitleLibrary = Pick<LibraryService, 'titlesById' | 'loadTitle'>
type TitleDefinition = GameUiDefinition<GameState, HydratedGameState>

export class TitleDefinitionLoader {
    loading = $state(false)
    failed = $state(false)
    private seq = 0
    private currentTitleId = ''
    private lastOnLoaded?: (definition: TitleDefinition) => void

    constructor(private readonly library: TitleLibrary) {}

    load(titleId: string, onLoaded?: (definition: TitleDefinition) => void): void {
        const seq = ++this.seq
        this.currentTitleId = titleId
        this.lastOnLoaded = onLoaded

        if (!titleId) {
            this.loading = false
            this.failed = false
            return
        }

        const loaded = untrack(() => this.library.titlesById[titleId])
        if (loaded) {
            this.loading = false
            this.failed = false
            onLoaded?.(loaded)
            return
        }

        this.loading = true
        this.failed = false
        void this.library.loadTitle(titleId, { priority: true }).then((definition) => {
            if (this.seq !== seq || this.currentTitleId !== titleId) return
            this.loading = false
            if (!definition) {
                this.failed = true
                return
            }
            onLoaded?.(definition)
        })
    }

    retry(): void {
        if (!this.currentTitleId || this.loading) return
        this.load(this.currentTitleId, this.lastOnLoaded)
    }

    reset(): void {
        this.load('')
    }
}

export function useTitleDefinition(
    library: TitleLibrary,
    getTitleId: () => string | undefined
): { readonly current: TitleDefinition | undefined } {
    $effect(() => {
        const id = getTitleId()
        if (id) void library.loadTitle(id)
    })

    return {
        get current() {
            const id = getTitleId()
            return id ? library.titlesById[id] : undefined
        }
    }
}
