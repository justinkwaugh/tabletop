<script lang="ts">
    import { untrack } from 'svelte'
    import type { Game } from '@tabletop/common'
    import { setAppContext } from '$lib/model/appContext.js'
    import type { HarnessAppContext } from '$lib/harness/harnessContext.js'
    import GameEditForm from '../GameEditForm.svelte'

    let { app, onsave }: { app: HarnessAppContext; onsave: (game: Game) => void } = $props()
    untrack(() => setAppContext(app))
</script>

<GameEditForm
    title={Object.values(app.libraryService.titlesById)[0]}
    oncancel={() => {}}
    {onsave}
/>
