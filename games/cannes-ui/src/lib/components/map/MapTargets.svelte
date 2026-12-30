<script lang="ts">
    import {
        ALL_SIDES,
        type Hex,
        hexKey,
        linkEnds,
        neighborAt,
        type Link,
        linkKey,
        sameLink,
        type Lot
    } from '@tabletop/cannes'
    import { tileArt } from '$lib/images/art.js'
    import {
        barOf,
        HEX_HEIGHT,
        HEX_WIDTH,
        hexCenter,
        hexPath,
        linkPath
    } from '$lib/map/geometry.js'
    import type { OpenSite } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { listed } from '$lib/words/itemWords.js'
    import { pressedBy } from '../pressedBy.js'
    import RodPiece from './RodPiece.svelte'

    const session = getGameSession()
    const { town, me } = $derived(session)

    let hovered: string | undefined = $state()
    const hover = (key: string) => ({
        onpointerenter: (event: PointerEvent) => {
            if (event.pointerType === 'mouse') hovered = key
        },
        onpointerleave: () => {
            if (hovered === key) hovered = undefined
        }
    })

    const color = $derived(session.colorOf(me?.playerId))
    const nameOf = (hex: Hex) =>
        town.isCannes(hex) ? 'Cannes' : (town.lotAt(hex)?.tile.name ?? 'an empty space')
    const between = (link: Link) => linkEnds(link).map(nameOf).join(' and ')

    const besides = (hex: Hex) =>
        listed([
            ...new Set(
                ALL_SIDES.map((side) => neighborAt(hex, side))
                    .filter((neighbor) => town.isBuilt(neighbor))
                    .map(nameOf)
            )
        ])

    const ghostAt = $derived.by(
        (): { site: OpenSite; turns: number; solid: boolean } | undefined => {
            const { site, sites } = session
            const at = site ? hexKey(site.hex) : hovered
            const open = sites.find(({ hex }) => hexKey(hex) === at)
            return (
                open && {
                    site: open,
                    turns: site?.turns ?? open.turns[0],
                    solid: site !== undefined
                }
            )
        }
    )
    const ports = $derived(session.ports)
    const portName = (port: Lot[]) =>
        `The party of ${port.length} ${port.length === 1 ? 'tile' : 'tiles'}`
</script>

{#each session.sites as site (hexKey(site.hex))}
    {@const key = hexKey(site.hex)}
    <path
        class="open"
        class:hovered={hovered === key}
        d={hexPath(site.hex, 9)}
        role="button"
        tabindex="0"
        aria-label="Lay the tile next to {besides(site.hex)}"
        data-hex={key}
        onclick={() => session.pressSite(site)}
        onkeydown={pressedBy(() => session.pressSite(site))}
        {...hover(key)}
    ></path>
{/each}

{#if ghostAt && session.tile !== undefined}
    {@const center = hexCenter(ghostAt.site.hex)}
    <g class="ghost" class:solid={ghostAt.solid}>
        <image
            href={tileArt(session.tile)}
            x={center.x - HEX_WIDTH / 2}
            y={center.y - HEX_HEIGHT / 2}
            width={HEX_WIDTH}
            height={HEX_HEIGHT}
            preserveAspectRatio="none"
            transform="rotate({ghostAt.turns * 60} {center.x.toFixed(2)} {center.y.toFixed(2)})"
        ></image>
        <path d={hexPath(ghostAt.site.hex)}></path>
        {#if ghostAt.solid}<path class="gold" d={hexPath(ghostAt.site.hex)}></path>{/if}
    </g>
{/if}

{#snippet place(link: Link, kind: 'rod' | 'cigar', label: string, press: () => void)}
    {@const { middle, angle } = barOf(link)}
    {@const key = linkKey(link)}
    <g
        class="link {kind}"
        class:hovered={hovered === key}
        style:--color={color}
        role="button"
        tabindex="0"
        aria-label={label}
        data-link={key}
        onclick={press}
        onkeydown={pressedBy(press)}
        {...hover(key)}
    >
        <path class="reach" d={linkPath(link)}></path>
        <g transform="translate({middle.x.toFixed(2)} {middle.y.toFixed(2)}) rotate({angle})">
            <path class="under" d="M-62 0H62"></path>
            <path class="dashes" d="M-60 0H60"></path>
        </g>
    </g>
{/snippet}

{#each session.rodPlaces as link (linkKey(link))}
    {@render place(link, 'rod', `Place a rod between ${between(link)}`, () =>
        session.pressRodPlace(link)
    )}
{/each}
{#each session.cigarPlaces as link (linkKey(link))}
    {@render place(link, 'cigar', `Place a cigar between ${between(link)}`, () =>
        session.pressCigarPlace(link)
    )}
{/each}

{#each session.looseRods as link (linkKey(link))}
    {@const { middle, angle } = barOf(link)}
    {@const isLifted = session.lifted !== undefined && sameLink(session.lifted, link)}
    <g
        class="loose"
        class:lifted={isLifted}
        role="button"
        tabindex="0"
        aria-pressed={isLifted}
        aria-label="Move the rod between {between(link)}"
        data-rod={linkKey(link)}
        onclick={() => session.pressRod(link)}
        onkeydown={pressedBy(() => session.pressRod(link))}
        {...hover(`rod ${linkKey(link)}`)}
    >
        <path class="reach" d={linkPath(link)}></path>
        <rect
            class="mount"
            x="-88"
            y="-23"
            width="176"
            height="46"
            rx="8"
            transform="translate({middle.x.toFixed(2)} {middle.y.toFixed(2)}) rotate({angle})"
        ></rect>
        <RodPiece {link} fill={color} raised />
    </g>
{/each}

{#each ports as port (port[0].tile.id)}
    <g
        class="port"
        role="button"
        tabindex="0"
        aria-label={portName(port)}
        onclick={() => session.sailTo(port)}
        onkeydown={pressedBy(() => session.sailTo(port))}
    >
        {#each port as { hex } (hexKey(hex))}<path d={hexPath(hex, 8)}></path>{/each}
    </g>
{/each}

<style>
    [role='button'] {
        cursor: pointer;
        pointer-events: all;
    }

    [role='button']:focus {
        outline: none;
    }

    .open {
        fill: #ffffff;
        fill-opacity: 0.4;
        stroke: #56635d;
        stroke-width: 5;
        stroke-dasharray: 20 13;
    }

    .open.hovered,
    .open:focus-visible {
        fill-opacity: 0.8;
        stroke-dasharray: none;
    }

    .ghost {
        pointer-events: none;
        opacity: 0.72;
    }

    .ghost.solid {
        opacity: 1;
    }

    .ghost path {
        fill: none;
        stroke: var(--cn-ink);
        stroke-width: 6;
        stroke-linejoin: round;
    }

    .solid path {
        stroke-width: 15;
    }

    .solid .gold {
        stroke: var(--cn-gold);
        stroke-width: 9;
    }

    .reach {
        fill: #fff;
        fill-opacity: 0;
    }

    .under {
        stroke: var(--cn-ink);
        stroke-width: 19;
    }

    .dashes {
        stroke: var(--color);
        stroke-width: 12;
        stroke-dasharray: 16 10;
    }

    .cigar .dashes {
        stroke: #b0582e;
    }

    .link .under,
    .link .dashes {
        fill: none;
        transition: opacity 0.1s;
    }

    .link .under {
        stroke-dasharray: 23 3;
        stroke-dashoffset: 1.5;
    }

    .link:is(.hovered, :focus-visible) .dashes,
    .link:is(.hovered, :focus-visible) .under {
        stroke-dasharray: none;
    }

    .mount {
        fill: #fff;
        stroke: var(--cn-ink);
        stroke-width: 5;
    }

    .loose:is(.hovered, :focus-visible) .mount,
    .lifted .mount {
        fill: var(--cn-gold);
    }

    .port path {
        fill: #ffffff;
        fill-opacity: 0.16;
        stroke: var(--cn-gold);
        stroke-width: 9;
        stroke-linejoin: round;
    }

    @media (hover: hover) {
        .port:hover path {
            fill-opacity: 0.35;
        }
    }
</style>
