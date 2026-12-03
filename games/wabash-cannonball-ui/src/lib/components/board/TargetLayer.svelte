<script lang="ts">
    import { mapHex, type HexId } from '@tabletop/wabash-cannonball'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { centredBaseline, hexCenter, hexPoints } from '$lib/utils/boardGeometry.js'
    import { PICK_TAG, pickTagWidth } from '$lib/utils/hexLayout.js'
    import { buildTag, developTag } from '$lib/utils/mapLabels.js'

    // Whether a click may pick: the map says no to the click that ends a long press.
    let { takesClick = () => true }: { takesClick?: () => boolean } = $props()

    const gameSession = getGameSession()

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

<!-- The picks: each whole hex takes the tap and carries its cost tag. A pick has no outline of
     its own; the dim layer beneath (the map layer's) covers every land hex that is not a pick. -->
<g class="target-layer">
    {#each picks as pick (pick.hexId)}
        {@const center = hexCenter(mapHex(pick.hexId))}
        {@const tagY = center.y + PICK_TAG.y}
        {@const tagWidth = pickTagWidth(pick.tag)}
        <g
            class="pick"
            role="button"
            tabindex="0"
            aria-label={label(pick.hexId, pick.tag)}
            data-hex={pick.hexId}
            onclick={() => {
                if (takesClick()) pick.choose()
            }}
            onkeydown={(event) => onKey(event, pick)}
        >
            <polygon class="hit" points={hexPoints(center)} fill="none" pointer-events="all"
            ></polygon>
            <rect
                x={center.x - tagWidth / 2}
                y={tagY - PICK_TAG.height / 2}
                width={tagWidth}
                height={PICK_TAG.height}
                rx="3"
                fill="var(--wc-panel)"
                stroke="var(--wc-ink)"
                stroke-width="1.2"
            ></rect>
            <text
                x={center.x}
                y={centredBaseline(tagY, PICK_TAG.size)}
                font-size={PICK_TAG.size}
                font-weight="800"
                text-anchor="middle"
                fill="var(--wc-ink)">{pick.tag}</text
            >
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
