<script lang="ts">
    import { Facing } from '@tabletop/card-territory'
    import type { Point } from '@tabletop/common'

    // The ways a pyramid may be turned, around it on the board: an arrow lying towards
    // each side, a standing pyramid above, and when turning is optional, a mark to leave it be.
    let {
        at,
        tilt,
        reach,
        grow,
        choices,
        optional,
        toTable,
        onchoose
    }: {
        at: Point
        tilt: number
        reach: number
        // How much larger than the board's own size the buttons are drawn, to keep them big
        // enough to tap where the board is drawn small.
        grow: number
        choices: readonly Facing[]
        optional: boolean
        // Which way each facing points on the table as it is seen.
        toTable: (facing: Facing) => Facing
        onchoose: (facing: Facing | undefined) => void
    } = $props()

    const ARROWS: { facing: Facing; dx: number; dy: number; angle: number; label: string }[] = [
        { facing: Facing.North, dx: 0, dy: -1, angle: 0, label: 'Point away' },
        { facing: Facing.East, dx: 1, dy: 0, angle: 90, label: 'Point right' },
        { facing: Facing.South, dx: 0, dy: 1, angle: 180, label: 'Point towards you' },
        { facing: Facing.West, dx: -1, dy: 0, angle: 270, label: 'Point left' }
    ]

    function choose(event: Event, facing: Facing | undefined) {
        event.stopPropagation()
        onchoose(facing)
    }
</script>

<g class="picker" transform="translate({at.x} {at.y})">
    <ellipse class="halo" rx={reach * 1.45} ry={reach * 1.45 * tilt}></ellipse>
    {#each ARROWS as arrow (arrow.facing)}
        {@const facing = choices.find((choice) => toTable(choice) === arrow.facing)}
        {#if facing !== undefined}
            <g
                class="choice"
                role="button"
                tabindex="0"
                aria-label={arrow.label}
                transform="translate({arrow.dx * reach} {arrow.dy *
                    reach *
                    tilt}) scale({grow}) scale(1 {tilt}) rotate({arrow.angle})"
                onclick={(event) => choose(event, facing)}
                onkeydown={(event) => {
                    if (event.key === 'Enter') choose(event, facing)
                }}
            >
                <circle class="button" r="25"></circle>
                <path class="glyph" d="M0 -14 L12 6 H4 V14 H-4 V6 H-12 Z"></path>
            </g>
        {/if}
    {/each}
    {#if choices.includes(Facing.Up)}
        <g
            class="choice"
            role="button"
            tabindex="0"
            aria-label="Stand upright"
            transform="scale({grow})"
            onclick={(event) => choose(event, Facing.Up)}
            onkeydown={(event) => {
                if (event.key === 'Enter') choose(event, Facing.Up)
            }}
        >
            <circle class="button" r="25"></circle>
            <path class="glyph" d="M0 -14 L12 12 H-12 Z"></path>
        </g>
    {/if}
    {#if optional}
        <g
            class="choice keep"
            role="button"
            tabindex="0"
            aria-label="Leave it as it points"
            transform="translate({reach * 1.05} {-reach * 1.05 * tilt}) scale({grow})"
            onclick={(event) => choose(event, undefined)}
            onkeydown={(event) => {
                if (event.key === 'Enter') choose(event, undefined)
            }}
        >
            <circle class="button" r="22"></circle>
            <path class="tick" d="M-9 1 L-2 8 L10 -7"></path>
        </g>
    {/if}
</g>

<style>
    .halo {
        fill: rgb(10 4 24 / 0.38);
        pointer-events: none;
    }

    .choice {
        cursor: pointer;
        outline: none;
    }

    .button {
        fill: rgb(14 8 30 / 0.92);
        stroke: var(--ct-mark);
        stroke-width: 3;
    }

    .glyph {
        fill: var(--ct-mark);
    }

    .tick {
        fill: none;
        stroke: var(--ct-mark);
        stroke-width: 4;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    @media (hover: hover) {
        .choice:hover .button {
            fill: rgb(40 30 70 / 0.95);
        }
    }

    .choice:focus-visible .button {
        stroke: white;
    }
</style>
