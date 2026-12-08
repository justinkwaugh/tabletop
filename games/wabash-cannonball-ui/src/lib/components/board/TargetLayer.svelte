<script lang="ts">
    import { mapHex, type HexId } from '@tabletop/wabash-cannonball'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { HEX_RADIUS, hexCenter, hexPoints } from '$lib/utils/boardGeometry.js'
    import { buildTag, developTag } from '$lib/utils/mapLabels.js'

    const gameSession = getGameSession()

    // A pick's ring, just inside its edge: a bright band with a fine dark rule outside it, crisp
    // on a light hex and on the dimmed ones round it.
    const PICK_RING = { edge: 1, width: 2.6 }

    type Pick = { hexId: HexId; tag: string; choose: () => void }

    const picks: Pick[] = $derived([
        ...gameSession.buildTargets.map((target) => ({
            hexId: target.hexId,
            tag: buildTag(target.cost),
            choose: () => gameSession.buildTrack(target.hexId)
        })),
        ...gameSession.developTargets.map((target) => ({
            hexId: target.hexId,
            tag: developTag(target.effects),
            choose: () => gameSession.develop(target.hexId)
        }))
    ])

    function label(hexId: HexId, tag: string): string {
        const hex = mapHex(hexId)
        return `${hex.name ?? hex.kind} ${tag}`
    }

    function onKey(event: KeyboardEvent, pick: Pick) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            pick.choose()
        }
    }
</script>

<!-- The picks: each whole hex takes the tap, inside a white ring edged with a fine dark rule; the
     dim layer beneath (the map layer's) darkens every land hex that is not a pick. The
     hex itself shows its cost and what developing it gives; the pick's accessible name says them
     too. -->
<g class="target-layer">
    {#each picks as pick (pick.hexId)}
        {@const center = hexCenter(mapHex(pick.hexId))}
        <g
            class="pick"
            role="button"
            tabindex="0"
            aria-label={label(pick.hexId, pick.tag)}
            data-hex={pick.hexId}
            onclick={() => pick.choose()}
            onkeydown={(event) => onKey(event, pick)}
        >
            <polygon class="hit" points={hexPoints(center)} fill="none" pointer-events="all"
            ></polygon>
            <polygon
                class="ring-edge"
                points={hexPoints(center, HEX_RADIUS - PICK_RING.edge / 2)}
                fill="none"
                stroke="var(--wc-pick-edge)"
                stroke-width={PICK_RING.edge}
                stroke-linejoin="round"
                pointer-events="none"
            ></polygon>
            <polygon
                class="ring"
                points={hexPoints(center, HEX_RADIUS - PICK_RING.edge - PICK_RING.width / 2)}
                fill="none"
                stroke="var(--wc-pick-ring)"
                stroke-width={PICK_RING.width}
                stroke-linejoin="round"
                pointer-events="none"
            ></polygon>
        </g>
    {/each}
</g>

<style>
    .pick {
        cursor: pointer;
        outline: none;
    }

    /* Keyboard focus only: an ink edge round the focused pick. */
    .pick:focus-visible .hit {
        stroke: var(--wc-ink);
        stroke-width: 2.5;
    }
</style>
