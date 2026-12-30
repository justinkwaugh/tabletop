<script lang="ts">
    import { Axis, innovationRanking } from '@tabletop/horseless-carriage'
    import { TrackMarkers } from '$lib/animators/trackMarkers.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted } from '$lib/words/counted.js'
    import { yearOfLeaving } from '$lib/words/marketWords.js'
    import BoardStage from '$lib/components/BoardStage.svelte'
    import MarkerKeys from './MarkerKeys.svelte'
    import TrackPlate from './TrackPlate.svelte'
    import { PLATE, POINTER_ROOM } from './trackShape.js'

    // The five tracks, the two that rule the market first.
    const session = getGameSession()
    const trackMarkers = new TrackMarkers(session)
    const position = $derived(session.gameState)
    const { research } = session

    const rows = $derived.by(() => {
        const { tracks } = position
        const leaving = yearOfLeaving(position)
        const ranking = innovationRanking(position)
        const inMarket = [Axis.Bottom, Axis.Left].map((axis) => ({
            dimension: tracks[axis],
            fate: leaving && tracks.obsolete === axis ? `Leaving ${leaving}` : 'In the market',
            isTurning: leaving !== undefined && tracks.obsolete === axis
        }))
        const waiting = tracks.offBoard.map((dimension) => {
            const points = ranking.find((entry) => entry.dimension === dimension)?.points ?? 0
            const isNext = leaving !== undefined && dimension === ranking[0].dimension
            return {
                dimension,
                fate: isNext ? `Next in (${counted(points, 'point')})` : counted(points, 'point'),
                isTurning: isNext
            }
        })
        return [...inMarket, ...waiting]
    })

    // In pixels: the words beside a track stay legible where the whole board is small.
    const size = $derived(
        session.compact
            ? { plate: 215, gap: 5, apart: 7, tag: { width: 104, height: 20, font: 13, inset: 7 } }
            : { plate: 350, gap: 9, apart: 12, tag: { width: 142, height: 26, font: 16, inset: 9 } }
    )
    const unit = $derived(size.plate / PLATE.width)
    const rowHeight = $derived((PLATE.height + POINTER_ROOM) * unit)
    const width = $derived(size.plate + size.apart + size.tag.width)
    const height = $derived(rows.length * (rowHeight + size.gap) - size.gap)
</script>

{#snippet keys()}
    {#if research.openCard}{#key research.openCard}<MarkerKeys
                card={research.openCard}
            />{/key}{/if}
{/snippet}

<div class="stage" class:compact={session.compact} {@attach trackMarkers.attach}>
    <div class="corner">
        <BoardStage controls={session.compact ? 'bottom-left' : 'top-right'} overlay={keys}>
            <div class="board">
                <svg {width} {height} viewBox="0 0 {width} {height}">
                    {#each rows as { dimension, fate, isTurning }, row (dimension)}
                        {@const { tag } = size}
                        <g transform="translate(0 {row * (rowHeight + size.gap)})">
                            <g transform="scale({unit}) translate(0 {POINTER_ROOM})">
                                <TrackPlate {dimension} />
                            </g>
                            <g
                                class="fate"
                                class:turning={isTurning}
                                transform="translate({size.plate + size.apart} {(rowHeight -
                                    tag.height) /
                                    2})"
                            >
                                <rect width={tag.width} height={tag.height} rx="4"></rect>
                                <text
                                    x={tag.inset}
                                    y={tag.height / 2 + tag.font * 0.33}
                                    font-size={tag.font}>{fate}</text
                                >
                            </g>
                        </g>
                    {/each}
                </svg>
            </div>
        </BoardStage>
    </div>
</div>

<style>
    .stage {
        container: research / size;
        display: flex;
        flex: 1;
        flex-direction: column;
        min-height: 0;
    }

    svg {
        display: block;
        overflow: hidden;
    }

    .fate rect {
        fill: var(--hc-ink);
    }

    .fate text {
        fill: var(--hc-cream);
    }

    .turning rect {
        fill: var(--hc-pick);
    }

    .turning text {
        fill: var(--hc-ink);
    }

    /* The zoom buttons lie beside the tracks, or under them on a tall screen, never over them. */
    .compact .board {
        padding-left: 42px;
    }

    .corner {
        display: contents;
    }

    .compact .corner {
        --zoom-controls-direction: column;
        --zoom-controls-padding: 6px 4px;
    }

    /* On its side a phone draws the board smaller, and the room beside it too. */
    @container research (height < 270px) {
        .compact .board {
            padding-left: 56px;
        }
    }

    @container research (aspect-ratio < 1 / 1) {
        .compact .board {
            padding: 0 0 38px;
        }

        .compact .corner {
            --zoom-controls-direction: row;
            --zoom-controls-padding: 4px 8px;
        }
    }
</style>
