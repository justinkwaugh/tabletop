<script lang="ts">
    import { BASE_AP } from '@tabletop/mexica'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import MaskIcon from './MaskIcon.svelte'

    const session = getGameSession()

    const me = $derived(session.myPlayer?.id)
    const tokens = $derived(
        me === undefined ? 0 : session.gameState.getPlayerState(me).actionTokens
    )
    const points = Array.from({ length: BASE_AP }, (_, index) => index)
</script>

<div class="points" title="Action points left this turn">
    {#each points as point (point)}<MaskIcon spent={point >= session.apLeft} />{/each}
    {#if tokens > 0}<b title="Action tokens">+{tokens}</b>{/if}
</div>

<style>
    .points {
        --mask: var(--mask-size, clamp(17px, 5.6vw, 22px));
        display: flex;
        align-items: center;
        gap: 2px;
    }

    .points :global(svg) {
        flex-shrink: 0;
        width: var(--mask);
        height: var(--mask);
    }

    b {
        margin-left: 3px;
        font-family: var(--mx-display);
        font-size: calc(var(--mask) * 0.72);
        font-weight: 400;
    }
</style>
