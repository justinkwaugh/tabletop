<script lang="ts" module>
    export type SeatChip = { readonly letter: string; readonly title: string }
    export type SeatBadge = { readonly text: string; readonly color?: string }
    export type WonCount = {
        readonly count: number
        readonly unit: 'card' | 'trick'
        // More than one trick's worth, drawn as a stack.
        readonly stacked: boolean
    }
</script>

<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { CardPlaces } from './cardPlaces.js'

    let {
        playerId,
        places,
        name,
        fill,
        ink,
        active = false,
        chips = [],
        badges = [],
        won,
        children
    }: {
        playerId: string
        places: CardPlaces
        name: string
        fill: string
        ink: string
        active?: boolean
        chips?: readonly SeatChip[]
        badges?: readonly SeatBadge[]
        won?: WonCount
        // The seat's cards: backs, or an open hand.
        children?: Snippet
    } = $props()

    const wonWhat = $derived(won && `${won.count === 1 ? won.unit : `${won.unit}s`} won`)
</script>

<div class="seat" class:active {@attach places.seat(playerId)}>
    <div class="plate" style:background={fill} style:color={ink}>
        <span class="name">{name}</span>
        {#each chips as { letter, title } (title)}<span class="chip" {title}>{letter}</span>{/each}
    </div>
    <div class="facts">
        {#each badges as { text, color } (text)}
            <span class="badge" style:background={color}>{text}</span>
        {/each}
        {#if won}
            <!-- What was won, face down, and how much; an outline until the first. -->
            <span class="won" title="{won.count} {wonWhat}">
                <span
                    class="pile"
                    class:empty={won.count === 0}
                    class:deep={won.stacked}
                    class:crossed={won.unit === 'trick'}
                    {@attach places.wonPile(playerId)}
                ></span>
                <span class="count">{won.count}</span>
                <span class="sr-only">{wonWhat}</span>
            </span>
        {/if}
    </div>
    {@render children?.()}
</div>

<style>
    .seat {
        --card-w: var(--seat-card, 37px);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        color: #f1e7cf;
    }

    .plate {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 3px 12px 2px;
        border-radius: 999px;
        font-weight: 700;
        /* Its edge is a border over the board, not a shadow (docs/phone-rendering.md). */
        border-bottom: 1px solid rgb(0 0 0 / 0.4);
        background-clip: padding-box;
    }

    .active .plate {
        outline: 3px solid #f2c94c;
        outline-offset: 2px;
    }

    .chip {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        font-size: 0.7rem;
        background: rgb(0 0 0 / 0.25);
    }

    .facts {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 0.8rem;
        min-height: var(--seat-facts, 1.2em);
    }

    .badge {
        padding: 0 6px;
        border-radius: 4px;
        background: rgb(0 0 0 / 0.3);
    }

    .won {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding-top: 3px;
    }

    .pile {
        width: 18px;
        height: 27px;
        border: 2px solid #f1e7cf;
        border-radius: 3px;
        background: var(--pile-back, #2d3a7c);
    }

    .pile.empty {
        border-style: dashed;
        background: transparent;
        opacity: 0.6;
    }

    .count {
        font-size: 1.25rem;
        font-weight: 800;
        line-height: 1;
    }

    .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }

    /* More than one trick: a second card behind, its edge showing up and to the right. Both are
       flat shapes rather than shadows (docs/phone-rendering.md). */
    .pile.deep {
        position: relative;
        border-color: transparent;
        background: transparent;
    }

    .pile.deep::before,
    .pile.deep::after {
        content: '';
        position: absolute;
        inset: -2px;
        border: 2px solid #f1e7cf;
        border-radius: 3px;
        background: var(--pile-back, #2d3a7c);
    }

    .pile.deep::before {
        translate: 3px -3px;
    }

    /* A pile of tricks lies crosswise, as players lay them out to count them: one trick across,
       then across another. The pile's own box stays upright, for the cards that fly into it. */
    .pile.crossed {
        position: relative;
        margin-inline: 4.5px;
        border-color: transparent;
        background: transparent;
    }

    .pile.crossed::after {
        content: '';
        position: absolute;
        inset: -2px;
        border: 2px solid #f1e7cf;
        border-radius: 3px;
        background: var(--pile-back, #2d3a7c);
        rotate: 90deg;
    }

    .pile.crossed.empty::after {
        border-style: dashed;
        background: transparent;
    }

    .pile.crossed::before {
        translate: none;
    }
</style>
