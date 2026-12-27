<script lang="ts">
    import { SvelteMap } from 'svelte/reactivity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CubeShape from './CubeShape.svelte'

    // Spies standing in one place, a cube for each player with a number once there are several.
    let { playerIds, size = 17 }: { playerIds: string[]; size?: number } = $props()

    const session = getGameSession()
    const groups = $derived.by(() => {
        const counts = new SvelteMap<string, number>()
        for (const playerId of playerIds) counts.set(playerId, (counts.get(playerId) ?? 0) + 1)
        return [...counts]
    })
</script>

<span class="cubes">
    {#each groups as [playerId, count] (playerId)}
        {@const tones = session.tonesOf(playerId)}
        <svg
            viewBox="-11 -11 22 23"
            width={size}
            height={size}
            role="img"
            aria-label="{count === 1 ? 'A spy' : `${count} spies`} of {session.nameOf(playerId)}"
        >
            <CubeShape {tones} />
            {#if count > 1}
                <text y="5.4" fill={tones.ink} style:stroke={tones.face}>{count}</text>
            {/if}
        </svg>
    {/each}
</span>

<style>
    .cubes {
        display: inline-flex;
        align-items: center;
        gap: 1px;
    }
    svg {
        display: block;
        flex-shrink: 0;
    }
    text {
        font-family: var(--pp-text);
        font-size: 15px;
        font-weight: 700;
        text-anchor: middle;
        stroke-width: 2.4;
        paint-order: stroke;
    }
</style>
