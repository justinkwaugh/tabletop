<script lang="ts">
    import {
        DIMENSION_NAMES,
        StationKind,
        STATIONS,
        stationRect
    } from '@tabletop/horseless-carriage'
    import { pressKey } from '$lib/components/pressKey.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { expansionRect, scaled, type Box } from './floorShape.js'
    import { placeKeys } from './keyPlace.js'
    import { isFlippable, isTurnable } from './placing.js'

    // The buttons beside the piece in question: turn, flip, arrows and take away.
    let {
        scale,
        view,
        tags
    }: {
        scale: number
        /** The part of the floor and the wall around it that is on screen. */
        view: Box
        tags: readonly Box[]
    } = $props()
    const session = getGameSession()
    const { works } = session

    type Key =
        | {
              kind: 'accept' | 'turn' | 'flip' | 'remove'
              label: string
              act: () => void
              off?: boolean
          }
        | { kind: 'arrow'; label: string; act: () => void; color: string; pressed: boolean }

    const piece: { box: Box; keys: Key[] } | undefined = $derived.by(() => {
        const { tool, chosen } = works
        const accept: Key = { kind: 'accept', label: 'Confirm', act: () => works.accept() }
        const turn: Key = { kind: 'turn', label: 'Turn', act: () => works.turn() }
        const flip: Key = {
            kind: 'flip',
            label: 'Mirror left to right',
            act: () => works.flip(),
            off: !works.canFlip
        }
        const remove: Key = { kind: 'remove', label: 'Remove', act: () => works.remove() }
        const removeArrows: Key = { ...remove, label: 'Remove new arrows' }
        if (tool?.kind === 'expansion') {
            const { expansion } = works.plan
            if (!expansion) return undefined
            return { box: scaled(expansionRect(expansion)), keys: [accept, turn, flip, remove] }
        }
        if (!chosen) return undefined
        const planned = works.isPlanned(chosen.id)
        const arrows: Key[] = works.arrowOffers.map(({ dimension }) => ({
            kind: 'arrow',
            label: `Add a ${DIMENSION_NAMES[dimension].toLowerCase()} arrow`,
            act: () => works.chooseArrow(dimension),
            color: `var(--hc-${dimension})`,
            pressed: tool?.kind === 'arrow' && tool.dimension === dimension
        }))
        const keys = [
            ...(works.canAccept ? [accept] : []),
            ...arrows,
            ...(planned && isTurnable(chosen.type) ? [turn] : []),
            ...(planned && isFlippable(chosen.type) ? [flip] : []),
            ...(planned ? [remove] : works.ownArrows(chosen.id).length > 0 ? [removeArrows] : [])
        ]
        return keys.length > 0 ? { box: scaled(stationRect(chosen)), keys } : undefined
    })

    // Drawn in a square of 44, and 38 pixels wide on screen at whatever scale the floor is.
    const SIZE = 44
    const GAP = 7
    const STEP = SIZE + GAP
    const EDGE = 4
    const ZOOM_BUTTONS = { width: 116, height: 46 }

    const room: Box = $derived.by(() => {
        const edge = EDGE / scale
        return {
            x: view.x + edge,
            y: view.y + edge,
            width: view.width - 2 * edge,
            height: view.height - 2 * edge
        }
    })
    const corner: Box = $derived.by(() => {
        const width = ZOOM_BUTTONS.width / scale
        const height = ZOOM_BUTTONS.height / scale
        return { x: view.x + view.width - width, y: view.y, width, height }
    })

    const place = $derived.by(() => {
        if (!piece) return undefined
        const { box, keys } = piece
        const length = keys.length * STEP - GAP
        const zoom = Math.min(
            Math.max(0.55, 38 / (SIZE * scale)),
            Math.max(room.width, room.height) / length
        )
        const isTechnology =
            works.chosen !== undefined &&
            STATIONS[works.chosen.type].kind === StationKind.Technology
        const spot = placeKeys({
            piece: box,
            long: length * zoom,
            short: SIZE * zoom,
            // An arrow beside the station stays in sight.
            apart: isTechnology ? 50 : 12,
            view: room,
            corner,
            others: [...(works.layout?.pieces.map(({ rect }) => scaled(rect)) ?? []), ...tags]
        })
        return { ...spot, zoom }
    })

    // The floor under the keys answers presses of its own.
    function keep(event: PointerEvent) {
        event.stopPropagation()
    }
</script>

{#if piece && place}
    <g transform="translate({place.x} {place.y}) scale({place.zoom})">
        {#each piece.keys as key, index (key.label)}
            <g
                class="key"
                class:accept={key.kind === 'accept'}
                class:off={key.kind !== 'arrow' && key.off}
                class:pressed={key.kind === 'arrow' && key.pressed}
                transform="translate({place.isColumn ? 0 : index * STEP} {place.isColumn
                    ? index * STEP
                    : 0})"
                role="button"
                tabindex="0"
                aria-label={key.label}
                aria-disabled={key.kind !== 'arrow' && key.off ? true : undefined}
                aria-pressed={key.kind === 'arrow' ? key.pressed : undefined}
                onpointerdown={keep}
                onpointerup={keep}
                onclick={key.act}
                onkeydown={(event) => pressKey(event, key.act)}
            >
                <title>{key.label}</title>
                <rect width={SIZE} height={SIZE} rx="6"></rect>
                {#if key.kind === 'accept'}
                    <path class="line" d="M11 23 19 31.500 34 13"></path>
                {:else if key.kind === 'turn'}
                    <path class="line" d="M31 15A11.5 11.5 0 1 0 33.4 24.5"></path>
                    <path class="solid" d="M34.5 8.5V19H24Z"></path>
                {:else if key.kind === 'flip'}
                    <path class="line" d="M22 9V35" stroke-dasharray="4 4"></path>
                    <path class="solid" d="M18 13V31H7.5Z"></path>
                    <path class="line thin" d="M26 13V31H36.5Z"></path>
                {:else if key.kind === 'remove'}
                    <path class="line" d="M13 13 31 31M31 13 13 31"></path>
                {:else if key.kind === 'arrow'}
                    <path
                        class="arrow"
                        d="M9 8H23.5L36.5 22 23.5 36H9L18.5 22Z"
                        style:fill={key.color}
                    ></path>
                {/if}
            </g>
        {/each}
    </g>
{/if}

<style>
    .key {
        pointer-events: auto;
        cursor: pointer;
        outline: none;
        touch-action: manipulation;
    }

    rect {
        fill: var(--hc-cream);
        stroke: var(--hc-ink);
        stroke-width: 3;
    }

    .accept rect {
        fill: var(--hc-ink);
        stroke: var(--hc-cream);
    }

    .pressed rect {
        fill: var(--hc-pick);
    }

    .off path {
        opacity: 0.3;
    }

    .key:focus-visible rect {
        stroke: var(--hc-belt-line);
        stroke-width: 5;
    }

    path {
        pointer-events: none;
    }

    .line {
        fill: none;
        stroke: var(--hc-ink);
        stroke-width: 4;
    }

    .accept .line {
        stroke: var(--hc-cream);
        stroke-width: 5;
    }

    .thin {
        stroke-width: 2.6;
        stroke-linejoin: round;
    }

    .solid {
        fill: var(--hc-ink);
    }

    .arrow {
        stroke: var(--hc-ink);
        stroke-width: 3.4;
        stroke-linejoin: round;
    }

    @media (hover: hover) {
        .key:not(.pressed, .accept):hover rect {
            fill: var(--hc-cream-low);
        }

        .accept:hover rect {
            fill: var(--hc-belt-hover);
        }
    }
</style>
