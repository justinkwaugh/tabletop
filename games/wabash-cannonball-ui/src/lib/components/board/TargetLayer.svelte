<script lang="ts">
    import { mapHex, type HexId } from '@tabletop/wabash-cannonball'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { HEX_RADIUS, centredBaseline, hexCenter, hexPoints } from '$lib/utils/boardGeometry.js'
    import { RING_TAG, ringTagWidth } from '$lib/utils/hexLayout.js'
    import { buildTag, developTag } from '$lib/utils/mapLabels.js'

    const gameSession = getGameSession()

    type Ring = { hexId: HexId; tag: string; choose: () => void }

    // A ring is gold dashes over an ink line, so it never reads as the map's gold coins.
    const RING = { inset: 3, casing: 4.2, dash: 2.4, dashes: '5 3' }

    const rings: Ring[] = $derived([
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

    function onKey(event: KeyboardEvent, ring: Ring) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            ring.choose()
        }
    }
</script>

<g class="target-layer">
    {#each rings as ring (ring.hexId)}
        {@const center = hexCenter(mapHex(ring.hexId))}
        {@const points = hexPoints(center, HEX_RADIUS - RING.inset)}
        {@const tagY = center.y + RING_TAG.y}
        {@const tagWidth = ringTagWidth(ring.tag)}
        <g
            class="ring"
            role="button"
            tabindex="0"
            aria-label={label(ring.hexId, ring.tag)}
            onclick={ring.choose}
            onkeydown={(event) => onKey(event, ring)}
        >
            <polygon
                {points}
                fill="var(--wc-gold-fill)"
                fill-opacity="0.45"
                stroke="var(--wc-ink)"
                stroke-width={RING.casing}
            ></polygon>
            <polygon
                class="dashes"
                {points}
                fill="none"
                stroke="var(--wc-gold)"
                stroke-width={RING.dash}
                stroke-dasharray={RING.dashes}
            ></polygon>
            <rect
                x={center.x - tagWidth / 2}
                y={tagY - RING_TAG.height / 2}
                width={tagWidth}
                height={RING_TAG.height}
                rx="3"
                fill="var(--wc-panel)"
                stroke="var(--wc-ink)"
                stroke-width="1.2"
            ></rect>
            <text
                x={center.x}
                y={centredBaseline(tagY, RING_TAG.size)}
                font-size={RING_TAG.size}
                font-weight="800"
                text-anchor="middle"
                fill="var(--wc-ink)">{ring.tag}</text
            >
        </g>
    {/each}
</g>

<style>
    .ring {
        cursor: pointer;
        outline: none;
    }

    .ring:focus-visible .dashes {
        stroke: var(--wc-panel);
    }
</style>
