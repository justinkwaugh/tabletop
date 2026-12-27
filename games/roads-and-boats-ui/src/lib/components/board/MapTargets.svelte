<script lang="ts">
    import type { Good, TileId } from '@tabletop/roads-and-boats'
    import { goodArt } from '$lib/images/art.js'
    import { TILE_RADIUS, hexPath, tileCenter, type Point } from '$lib/map/geometry.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // What can be pressed on the map. A pointer presses the map itself, which knows the nearest
    // target; these take the keyboard and the words for a screen reader.
    const session = getGameSession()
    const { map } = session

    type Target = {
        readonly key: string
        readonly words: string
        readonly tile: TileId
        readonly at?: Point
        readonly label?: string
        readonly good?: Good
        readonly count?: number
        readonly waits?: boolean
        readonly press: () => void
    }

    const LABEL_Y = TILE_RADIUS - 40
    const targets: Target[] = $derived([
        ...map.marks.flatMap((mark): Target[] => {
            if (map.spots.some(({ tile }) => tile === mark.tile)) return []
            const { tile, words, label, waits, spots } = mark
            const { x, y } = tileCenter(tile)
            return [
                {
                    key: `tile ${tile}`,
                    words,
                    tile,
                    waits,
                    ...(label !== undefined || waits ? { at: { x, y: y + LABEL_Y } } : {}),
                    ...(label === undefined ? {} : { label }),
                    press: () => (spots.length > 0 ? spots[0].press() : map.pressTile(tile))
                }
            ]
        }),
        ...map.spots,
        ...map.lines.map(({ spot }) => spot)
    ])

    function pressKey(event: KeyboardEvent, target: Target) {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        event.stopPropagation()
        const board =
            event.currentTarget instanceof SVGElement && event.currentTarget.ownerSVGElement
        target.press()
        // The target may go with its press, and the keyboard must not lose its place on the page.
        if (board) board.focus()
    }
</script>

{#each targets as target (target.key)}
    {@const { at, tile, words, label, good, count = 1, waits } = target}
    <g
        class="target"
        role="button"
        tabindex="0"
        aria-label={waits ? `${words}, others may come first` : words}
        onkeydown={(event) => pressKey(event, target)}
    >
        <path class="ring" d={hexPath(tile, 20)}></path>
        {#if at}
            <g transform="translate({at.x.toFixed(1)} {at.y.toFixed(1)})">
                <circle class:wait={waits} r={good ? 50 : 35}></circle>
                {#if waits}
                    <path class="hands" d="M0 -17V1L12 10"></path>
                {:else if good}
                    <image href={goodArt(good)} x="-29" y="-29" width="58" height="58"></image>
                    <rect class="rim" x="-29" y="-29" width="58" height="58" rx="3"></rect>
                    {#if count > 1}<text class="count" x="36" y="42">{count}</text>{/if}
                {:else if label !== undefined}
                    <text y="20">{label}</text>
                {:else}
                    <circle class="dot" r="14"></circle>
                {/if}
            </g>
        {/if}
    </g>
{/each}

<style>
    .target {
        outline: none;
    }

    .ring {
        fill: none;
        stroke: none;
    }

    .target:focus-visible .ring {
        stroke: #fff;
        stroke-width: 14;
        stroke-dasharray: 20 14;
    }

    .target:focus-visible circle {
        stroke-width: 15;
    }

    circle {
        fill: #fff;
        stroke: #1d1713;
        stroke-width: 7;
    }

    .wait {
        fill: #d5cab4;
    }

    .hands {
        fill: none;
        stroke: #1d1713;
        stroke-linecap: round;
        stroke-width: 6.5;
    }

    .rim {
        fill: none;
        stroke: #1d1713;
        stroke-width: 5;
    }

    .dot {
        fill: #1d1713;
        stroke: none;
    }

    text {
        font: 900 56px/1 var(--rb-cut);
        text-anchor: middle;
        fill: #1d1713;
    }

    .count {
        font-size: 46px;
        fill: #fff;
        stroke: #1d1713;
        stroke-width: 11;
        stroke-linejoin: round;
        paint-order: stroke;
    }
</style>
