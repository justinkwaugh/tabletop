<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { Color } from '@tabletop/common'
    import { PyramidSize } from '@tabletop/card-territory'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import type { TableFaction } from '../model/tableSession.svelte.js'
    import { asPyramidColor } from '../board/placement.js'
    import CardBackFan from './CardBackFan.svelte'
    import PyramidGlyph from './PyramidGlyph.svelte'

    // A phone's small player cards, above the game, one for each colour in turn order: its
    // score, its hand and its stash, and any mark of the title's own after the score. Each opens
    // the players' column.
    let {
        factions,
        target,
        scoreOf,
        stashCount,
        labelOf,
        paletteOf,
        isTurn,
        isOut,
        isAlert,
        mark,
        onopen
    }: {
        factions: readonly TableFaction[]
        target?: number
        scoreOf?: (factionId: number) => number
        stashCount: (factionId: number, size: PyramidSize) => number
        labelOf: (factionId: number) => string
        paletteOf: (color: Color) => { fill: string } | undefined
        isTurn: (factionId: number) => boolean
        isOut?: (factionId: number) => boolean
        isAlert?: (factionId: number) => boolean
        mark?: Snippet<[number]>
        onopen: () => void
    } = $props()

    const session = getTableSession()
    const SIZES = [PyramidSize.Small, PyramidSize.Medium, PyramidSize.Large] as const
</script>

<div class="strip" class:many={factions.length > 4}>
    {#each factions as faction (faction.id)}
        {@const score = scoreOf?.(faction.id)}
        <button
            type="button"
            class="small-card"
            class:turn={isTurn(faction.id) || session.awaitsBid(faction.id)}
            class:alert={isAlert?.(faction.id) ?? false}
            class:out={isOut?.(faction.id) ?? false}
            style:--faction={paletteOf(faction.color)?.fill}
            aria-label={[
                `${labelOf(faction.id)}: `,
                score === undefined ? '' : `${score} points, `,
                `${faction.handCount} cards in hand. Show the players`
            ].join('')}
            onclick={onopen}
        >
            <span class="inner">
                <span class="standing">
                    {#if score !== undefined}
                        <span class="score"
                            >{score}{#if target !== undefined}<span class="of">/{target}</span
                                >{/if}</span
                        >
                    {/if}
                    {@render mark?.(faction.id)}
                    <span class="hand">
                        <span class="fan" {@attach session.cardFlights.faction(faction.id)}
                            ><CardBackFan count={3} height={17} /></span
                        >{faction.handCount}
                    </span>
                </span>
                <span class="stash">
                    {#each SIZES as size (size)}
                        {@const count = stashCount(faction.id, size)}
                        <span class="pile" class:gone={count === 0}>
                            <PyramidGlyph
                                color={asPyramidColor(faction.color)}
                                {size}
                                height={17}
                            />{count}
                        </span>
                    {/each}
                </span>
            </span>
        </button>
    {/each}
</div>

<style>
    .strip {
        display: flex;
        gap: 8px;
        padding: 2px 2px 6px;
    }

    .strip.many {
        gap: 5px;
    }

    /* The full card's plaque cut down: washed in its colour, a ribbon of the colour down its left
       edge. */
    .small-card {
        container-type: inline-size;
        position: relative;
        flex: 1;
        min-width: 0;
        height: 42px;
        border: 1px solid var(--ct-panel-edge);
        border-radius: 7px;
        background:
            linear-gradient(
                100deg,
                color-mix(in srgb, var(--faction) 34%, transparent) 0,
                color-mix(in srgb, var(--faction) 10%, transparent) 70%
            ),
            var(--ct-panel);
        box-shadow: 0 1px 4px rgb(0 0 0 / 0.4);
        color: var(--ct-ink);
        overflow: hidden;
    }

    .small-card::before {
        content: '';
        position: absolute;
        inset: 0 auto 0 0;
        width: 5px;
        background: var(--faction);
        box-shadow: inset -1px 0 0 rgb(214 181 104 / 0.5);
    }

    .small-card.turn {
        border-color: var(--ct-gold);
        box-shadow: 0 0 0 1px var(--ct-gold);
    }

    .small-card.alert {
        border-color: var(--ct-challenge);
        box-shadow: 0 0 0 1px var(--ct-challenge);
    }

    .small-card.out {
        opacity: 0.55;
    }

    .inner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        height: 100%;
        padding: 0 8px 0 13px;
        font-size: 14px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        line-height: 1;
    }

    .standing,
    .stash,
    .hand,
    .pile {
        display: flex;
        align-items: center;
    }

    .standing {
        gap: 9px;
    }

    .stash {
        gap: 5px;
    }

    .hand,
    .pile {
        gap: 2px;
    }

    .fan {
        display: flex;
    }

    .score {
        font-size: 21px;
        font-weight: 700;
        color: var(--ct-gold);
    }

    .of {
        margin-left: 1px;
        font-size: 11px;
        color: var(--ct-ink-quiet);
    }

    .pile.gone {
        opacity: 0.4;
    }

    /* On one row, a challenge's mark takes the room of the target. */
    @container (width >= 172px) {
        .alert .of {
            display: none;
        }
    }

    /* From three to the row, its stash goes under its score and hand. */
    @container (width < 172px) {
        .inner {
            flex-direction: column;
            align-items: stretch;
            justify-content: center;
            gap: 2px;
            padding: 0 5px 0 10px;
            font-size: 12px;
        }

        .standing,
        .stash {
            justify-content: space-between;
            gap: 0;
        }

        .score {
            font-size: 17px;
        }
    }

    @container (width < 80px) {
        .inner {
            padding: 0 3px 0 7px;
            font-size: 11px;
        }

        .of {
            display: none;
        }

        .hand,
        .pile {
            gap: 0;
        }
    }

    @container (width < 62px) {
        .inner {
            padding: 0 2px 0 6px;
            font-size: 10px;
        }

        .score {
            font-size: 15px;
        }

        .fan :global(svg) {
            height: 13px !important;
        }

        .pile :global(svg) {
            width: auto;
            height: 12px;
        }
    }

    @container (width < 50px) {
        .inner {
            padding-left: 5px;
            font-size: 9px;
        }

        .score {
            font-size: 13px;
        }

        .fan :global(svg) {
            height: 11px !important;
        }

        .pile :global(svg) {
            height: 9px;
        }
    }
</style>
