<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import OwnershipMarker from '../board/OwnershipMarker.svelte'

    // A player by their ownership marker, with their name unless `bare`, where the marker alone
    // stands for them and the name is its tooltip.
    let { playerId, bare = false }: { playerId: string; bare?: boolean } = $props()

    const session = getGameSession()
    const name = $derived(session.nameOf(playerId))
</script>

<span class="who" title={bare ? name : undefined}>
    <svg viewBox="-12 -12 24 24" class="marker" aria-hidden="true">
        <OwnershipMarker x={0} y={0} size={22} color={session.colors.getPlayerColor(playerId)} />
    </svg>
    {#if bare}<span class="sr-only">{name}</span>{:else}<span class="name">{name}</span>{/if}
</span>

<style>
    /* Inline text, so it sits on the line's baseline like the words round it; the marker is
       lowered to centre on the letters. */
    .who {
        white-space: nowrap;
    }
    /* Placed by its marker: anchored any higher, the hidden names of a long history stretch the
       page's scroll range and wheeling past the history's end scrolls the page. */
    .who:has(.sr-only) {
        position: relative;
    }
    .marker {
        display: inline-block;
        width: 15px;
        height: 15px;
        vertical-align: -3px;
    }
    .name {
        font-weight: 700;
    }
    .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
    }
</style>
