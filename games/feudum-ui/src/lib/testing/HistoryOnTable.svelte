<script lang="ts">
    import History from '$lib/components/History.svelte'
    import type { FeudumGameSession } from '$lib/model/session.svelte.js'
    import { setGameSession } from '$lib/model/sessionContext.svelte.js'

    let { session }: { session: FeudumGameSession } = $props()

    // svelte-ignore state_referenced_locally
    setGameSession(session)
</script>

<History />
