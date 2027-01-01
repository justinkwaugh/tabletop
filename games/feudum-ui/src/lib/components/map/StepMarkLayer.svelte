<script lang="ts">
    import MonsterToken from '$lib/components/pieces/MonsterToken.svelte'
    import PawnPiece from '$lib/components/pieces/PawnPiece.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import type { ShownMarks } from '$lib/model/shownMarks.js'
    import type { GonePiece } from '$lib/model/stepMarks.js'
    import { RoundRing, SpaceCentres } from '$lib/utils/boardGeometry.js'
    import {
        arrowShape,
        GoneCross,
        GoneSize,
        MarkLines,
        MostGone
    } from '$lib/utils/stepMarkShapes.js'
    import CountChip from './CountChip.svelte'

    let {
        marks,
        paintOf,
        pixel
    }: {
        marks: ShownMarks
        paintOf: (playerId: string) => SeatPaint
        /** Board units for one px on screen. */
        pixel: number
    } = $props()

    const Edge = 'var(--feudum-pick-core)'
    const Cream = 'var(--feudum-parchment)'
    const colourOf = (seat: string | undefined) => (seat ? paintOf(seat).fill : Cream)

    const PieceSize = 54
    const { at: CrossAt, arm } = GoneCross
    const CrossPath = `M${-arm} ${-arm} L${arm} ${arm} M${arm} ${-arm} L${-arm} ${arm}`

    let line = $derived({
        ring: MarkLines.ring * pixel,
        arrow: MarkLines.arrow * pixel,
        edge: 2 * MarkLines.edge * pixel,
        arrowEdge: 2 * MarkLines.arrowEdge * pixel,
        rim: MarkLines.rim * pixel
    })
    let arrows = $derived(
        marks.arrows.map((arrow, index) => {
            const before = marks.arrows
                .slice(0, index)
                .filter(({ from, to }) => from === arrow.from && to === arrow.to).length
            return arrowShape(arrow, pixel, before)
        })
    )
</script>

{#snippet piece(gone: GonePiece)}
    {@const paint = paintOf(gone.playerId)}
    {@const at = { size: PieceSize, x: -PieceSize / 2, y: -PieceSize / 2 }}
    {#if gone.kind === 'pawn'}
        <PawnPiece {paint} character={gone.character} {...at} />
    {:else if gone.kind === 'monster'}
        <MonsterToken {paint} monster={gone.monster} {...at} />
    {:else}
        <SeatToken kind="marker" {paint} {...at} />
    {/if}
{/snippet}

<g aria-hidden="true">
    {#each arrows as { shaft, head }, index (index)}
        <g data-step-arrow fill="none" stroke-linecap="round" stroke-linejoin="round">
            <path class="fades" d={shaft} stroke={Edge} stroke-width={line.arrow + line.arrowEdge}
            ></path>
            <path class="fades" d={head} stroke={Edge} stroke-width={line.arrowEdge}></path>
            <path
                class="fades"
                d={shaft}
                stroke={colourOf(marks.seat)}
                stroke-width={line.arrow}
                data-arrow-line
            ></path>
            <path class="fades" d={head} fill={colourOf(marks.seat)}></path>
        </g>
    {/each}
    {#each marks.spaces as { spaceId, seat } (spaceId)}
        {@const { x, y } = SpaceCentres[spaceId]}
        <g transform="translate({x} {y})" fill="none" data-step-mark={spaceId}>
            <circle
                class="fades"
                r={RoundRing.radius}
                stroke={Edge}
                stroke-width={line.ring + line.edge}
            ></circle>
            <circle
                class="fades"
                r={RoundRing.radius}
                stroke={colourOf(seat)}
                stroke-width={line.ring}
                data-mark-line
            ></circle>
        </g>
    {/each}
    {#each marks.left as { spaceId, gone, place: { at, more } } (spaceId)}
        <g data-step-gone={spaceId}>
            {#each gone.slice(0, MostGone) as one, index (index)}
                <g transform="translate({at[index].x} {at[index].y})" data-gone={one.kind}>
                    <g class="grows">
                        <circle
                            r={(GoneSize - line.rim) / 2}
                            fill={Cream}
                            stroke="var(--feudum-map-ink)"
                            stroke-width={line.rim}
                        ></circle>
                        {@render piece(one)}
                        <!-- docs/phone-rendering.md: a paler disc over it, and no group's opacity. -->
                        <circle r={GoneSize / 2 - line.rim} fill={Cream} fill-opacity="0.4"
                        ></circle>
                        <g
                            transform="translate({CrossAt} {-CrossAt})"
                            fill="none"
                            stroke-linecap="round"
                        >
                            <path d={CrossPath} stroke={Edge} stroke-width={line.arrow + line.edge}
                            ></path>
                            <path
                                d={CrossPath}
                                stroke="var(--feudum-crossed)"
                                stroke-width={line.arrow}
                            ></path>
                        </g>
                    </g>
                </g>
            {/each}
            {#if more}
                <CountChip count={more.count} x={more.at.x} y={more.at.y} />
            {/if}
        </g>
    {/each}
</g>

<style>
    @media (prefers-reduced-motion: no-preference) {
        .fades {
            animation: mark-fades 0.2s ease-out;
        }

        .grows {
            animation: mark-grows 0.2s ease-out;
        }
    }

    @keyframes mark-fades {
        from {
            opacity: 0;
        }
    }

    @keyframes mark-grows {
        from {
            transform: scale(0);
        }
    }
</style>
