<script lang="ts">
    import type { Good, HolderId } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Pile from '../ui/Pile.svelte'

    let { from, good, count, size }: { from: HolderId; good: Good; count: number; size: number } =
        $props()

    const { cargo } = getGameSession()
</script>

<Pile
    {good}
    {count}
    {size}
    verb="Load"
    can={cargo.canLoad(from, good)}
    onpress={() => cargo.load(from, [{ good, count: 1 }])}
    onhold={() => cargo.load(from, cargo.loadOf(from, [{ good, count }]))}
/>
