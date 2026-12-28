<script lang="ts">
    import { isPlaceHolder, type HolderId } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Bed from './Bed.svelte'
    import Fleet from './Fleet.svelte'

    let {
        holder,
        width = 36,
        laden = false
    }: { holder: HolderId; width?: number; laden?: boolean } = $props()

    const session = getGameSession()
    const transporter = $derived(
        isPlaceHolder(holder) ? undefined : session.gameState.transporter(holder)
    )
</script>

{#if transporter}<Fleet
        kind={transporter.kind}
        fill={session.colorOf(transporter.playerId)}
        {width}
    />{#if laden && transporter.cargo.length > 0}<Bed {transporter} slot={14} />{/if}{:else}<span
        >Ground</span
    >{/if}

<style>
    span {
        font-size: 15px;
        font-weight: 700;
    }
</style>
