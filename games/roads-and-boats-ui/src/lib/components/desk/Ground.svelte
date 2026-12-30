<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { TileId } from '@tabletop/roads-and-boats'
    import { groundArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // What stands tall at one end reaches into the sky, and takes `tall` pixels of it.
    let {
        tile,
        label,
        tall,
        tallAt = 'right',
        sky,
        children
    }: {
        tile?: TileId
        label: string
        tall?: number
        tallAt?: 'left' | 'right'
        sky?: Snippet
        children?: Snippet
    } = $props()

    const session = getGameSession()
    const id = $props.id()

    const art = $derived(
        tile === undefined
            ? undefined
            : groundArt(session.land.terrain(tile), session.land.isSea(tile))
    )
    let width = $state(390)
    let height = $state(120)

    const HORIZON = [
        [-4, 8, 30, 1, 62, 3, 98, 6],
        [168, 9, 206, 4],
        [286, 2, 322, 6],
        [372, 9, 396, 5]
    ]
    const horizon = $derived.by(() => {
        const along = (points: readonly number[]) =>
            points
                .map((value, index) => (index % 2 === 0 ? (value * width) / 390 : value))
                .map((value) => value.toFixed(1))
                .join(' ')
        const [[x, y, ...curve], ...onward] = HORIZON
        const smooth = onward.map((points) => `S${along(points)}`).join('')
        return `M${along([x, y])}C${along(curve)}${smooth}`
    })
</script>

<section
    class="ground"
    class:strip={session.compact}
    class:rb-plot={!session.compact}
    class:cardboard={art === undefined}
    class:tall={tall !== undefined}
    class:left={tallAt === 'left'}
    style:--hand={tall === undefined ? undefined : `${tall}px`}
    aria-label={label}
>
    {#if sky}<div class="sky">{@render sky()}</div>{/if}
    <div class="earth" bind:clientWidth={width} bind:clientHeight={height}>
        {#if art}
            <svg class="land" width="100%" height={height + 9} aria-hidden="true">
                <defs>
                    <pattern
                        id="{id}-ground"
                        width="704"
                        height="400"
                        patternUnits="userSpaceOnUse"
                    >
                        <image href={art} width="704" height="400"></image>
                    </pattern>
                </defs>
                <path fill="url(#{id}-ground)" d="{horizon}V{height + 12}H-4Z"></path>
                <path class="horizon" d={horizon}></path>
            </svg>
        {/if}
        <div class="inner">{@render children?.()}</div>
    </div>
</section>

<style>
    .ground {
        position: relative;
        display: flex;
        flex-direction: column;
        min-height: 0;
        color: var(--rb-ink);
    }

    .earth {
        position: relative;
        min-height: 0;
    }

    .land {
        position: absolute;
        top: -8px;
        left: 0;
        display: block;
        overflow: hidden;
    }

    .horizon {
        fill: none;
        stroke: var(--rb-ink);
        stroke-width: 2.5;
    }

    .inner {
        position: relative;
        height: 100%;
    }

    .sky {
        position: relative;
        z-index: 1;
        display: flex;
        flex-wrap: wrap-reverse;
        align-items: flex-start;
        gap: 6px;
        padding: 0 8px;
        margin-bottom: -5px;
        pointer-events: none;
    }

    /* Houses and pieces stand on the ground; what is only pressed hangs in the air. */
    .sky > :global(:is(.segments, .stepper, .rb-button)) {
        margin-bottom: 12px;
    }

    .sky > :global(*) {
        pointer-events: auto;
    }

    .strip .sky {
        padding-right: var(--hand, 8px);
    }

    .strip.left .sky {
        padding-right: 8px;
        padding-left: var(--hand, 8px);
    }

    .strip .earth {
        display: flex;
        flex-direction: column;
        min-height: var(--rb-strip-least, 118px);
        max-height: var(--rb-ground-most, min(56cqh, 330px));
    }

    /* With nothing in the sky, the slips above stay clear of the horizon. */
    .strip:not(.cardboard) > .earth:first-child {
        margin-top: 12px;
    }

    .strip.cardboard .earth {
        min-height: 0;
        max-height: var(--rb-ground-most, min(60cqh, 340px));
    }

    .strip .inner {
        flex: 1;
        min-height: 0;
        overflow: hidden auto;
        scrollbar-width: none;
    }

    .strip.tall .inner {
        overflow: visible;
    }

    .strip.cardboard .earth {
        border-top: 2.5px solid var(--rb-ink);
        background: var(--rb-cardboard);
    }

    .rb-plot {
        background: #5e7f8d;
    }

    .rb-plot .sky {
        flex: none;
        align-content: flex-end;
        min-height: 66px;
        padding: 8px 10px 0;
    }

    .rb-plot .earth,
    .rb-plot .inner {
        display: flex;
        flex: 1 0 auto;
        flex-direction: column;
    }

    .rb-plot .inner {
        height: auto;
    }

    .rb-plot.cardboard {
        background: var(--rb-cardboard);
    }
</style>
