<script lang="ts">
    import { HistoryKeyControls } from '@tabletop/frontend-components'
    import { setGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { FeudumGameSession } from '$lib/model/session.svelte.js'

    /** The app's own keys, which it hears on the window beside every game's table. */
    let { gameSession }: { gameSession: FeudumGameSession } = $props()

    // svelte-ignore state_referenced_locally
    setGameSession(gameSession)
</script>

<HistoryKeyControls />
