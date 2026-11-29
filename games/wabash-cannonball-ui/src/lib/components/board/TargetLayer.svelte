<script lang="ts">
    import { HexKind, mapHex, type HexId } from '@tabletop/wabash-cannonball'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { HEX_RADIUS, centredBaseline, hexCenter, hexPoints } from '$lib/utils/boardGeometry.js'
    import { buildTag, developTag } from '$lib/utils/mapLabels.js'

    const gameSession = getGameSession()

    type Ring = { hexId: HexId; tag: string; choose: () => void }

    const TAG_SIZE = 10.5
    const TAG_HEIGHT = 14
    const TAG_OFFSET = 18
    const PLAIN_KINDS: readonly HexKind[] = [HexKind.Farm, HexKind.Timber, HexKind.Mine]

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

    // A ring's tag sits inside its hex: at the bottom of a farm, timber or mine, at the top of a city.
    function tagCentre(hexId: HexId): number {
        return PLAIN_KINDS.includes(mapHex(hexId).kind) ? TAG_OFFSET : -TAG_OFFSET
    }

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
        {@const tagY = center.y + tagCentre(ring.hexId)}
        {@const tagWidth = 9 + 6.2 * ring.tag.length}
        <g
            class="ring"
            role="button"
            tabindex="0"
            aria-label={label(ring.hexId, ring.tag)}
            onclick={ring.choose}
            onkeydown={(event) => onKey(event, ring)}
        >
            <polygon
                points={hexPoints(center, HEX_RADIUS - 3)}
                fill="var(--wc-gold-fill)"
                fill-opacity="0.45"
                stroke="var(--wc-gold)"
                stroke-width="2.6"
                stroke-dasharray="5 3"
            ></polygon>
            <rect
                x={center.x - tagWidth / 2}
                y={tagY - TAG_HEIGHT / 2}
                width={tagWidth}
                height={TAG_HEIGHT}
                rx="3"
                fill="var(--wc-panel)"
                stroke="var(--wc-gold)"
                stroke-width="1.4"
            ></rect>
            <text
                x={center.x}
                y={centredBaseline(tagY, TAG_SIZE)}
                font-size={TAG_SIZE}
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

    .ring:focus-visible polygon {
        stroke: var(--wc-ink);
    }
</style>
