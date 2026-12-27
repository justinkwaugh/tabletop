<script lang="ts">
    import { isPlaceHolder, type HolderId } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Fleet from './Fleet.svelte'

    let { holder, width = 36 }: { holder: HolderId; width?: number } = $props()

    const session = getGameSession()
    const transporter = $derived(
        isPlaceHolder(holder)
            ? undefined
            : session.gameState.transporters.find(({ id }) => id === holder)
    )
</script>

{#if transporter}<Fleet
        kind={transporter.kind}
        fill={session.colorOf(transporter.playerId)}
        {width}
    />{:else}<span>Ground</span>{/if}

<style>
    span {
        font-size: 15px;
        font-weight: 700;
    }
</style>
