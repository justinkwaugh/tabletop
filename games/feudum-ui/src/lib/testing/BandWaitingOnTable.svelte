<script lang="ts">
    import BandWaiting from '$lib/components/table/BandWaiting.svelte'
    import type { FeudumGameSession } from '$lib/model/session.svelte.js'
    import { setGameSession } from '$lib/model/sessionContext.svelte.js'

    let {
        session,
        on,
        ring = false
    }: { session: FeudumGameSession; on: readonly string[]; ring?: boolean } = $props()

    // svelte-ignore state_referenced_locally
    setGameSession(session)
</script>

<BandWaiting {on} lines={1} {ring} />
