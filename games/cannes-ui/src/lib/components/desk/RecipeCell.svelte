<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { Item, SomeStock } from '@tabletop/cannes'
    import { recipeParts } from '$lib/model/recipeParts.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Icon from '../ui/Icon.svelte'
    import ItemArt from '../ui/ItemArt.svelte'
    import CellHead from './CellHead.svelte'

    let {
        name,
        words,
        inputs,
        output,
        item,
        held,
        size,
        inNetwork,
        isReady,
        isChosen,
        oneLine = false,
        press
    }: {
        name: string
        words: string
        inputs: SomeStock
        output: Snippet
        item?: Item
        held?: number
        size: number
        inNetwork: boolean
        isReady: boolean
        isChosen?: boolean
        oneLine?: boolean
        press: () => void
    } = $props()

    const session = getGameSession()
    const { layout } = session
    const parts = $derived(recipeParts(inputs, session.startingStock))
</script>

<button
    type="button"
    class="cell"
    class:idle={!inNetwork}
    class:short={layout.compact || layout.fine}
    class:rows={layout.compact}
    class:tiny={layout.small && !layout.sideways}
    class:one-line={oneLine}
    data-item={item}
    aria-pressed={isChosen}
    disabled={!isReady}
    aria-label="{words}.{held === undefined ? '' : ` You have ${held}.`}{inNetwork
        ? ''
        : ' Not in your network.'}"
    title={words}
    onclick={press}
>
    <CellHead {name} {held} />
    <span class="how"
        >{#each parts as part, index (index)}<span class="part" class:lacking={!part.isHeld}
                ><ItemArt item={part.item} {size} /></span
            >{/each}{#if !oneLine}<Icon
                name="right"
                size={size < 28 ? 10 : 13}
                weight={3.6}
            />{@render output()}{/if}</span
    >
</button>

<style>
    .cell {
        display: grid;
        grid-template-rows: auto minmax(0, 1fr);
        gap: 2px;
        min-width: 0;
        padding: 4px 6px 5px;
        border: 2px solid var(--cn-off);
        border-radius: 5px;
        color: var(--cn-ink);
        text-align: left;
        touch-action: manipulation;
    }

    .idle {
        border-color: transparent;
        background: #ede7d5;
    }

    .cell:not(:disabled) {
        border-color: var(--cn-ink);
        background: #fff;
        box-shadow: inset 0 0 0 2.5px var(--cn-gold);
    }

    .cell[aria-pressed='true']:not(:disabled) {
        background: var(--cn-gold);
    }

    .how {
        display: flex;
        align-items: center;
        gap: 3px;
        min-width: 0;
    }

    .part {
        display: flex;
    }

    .cell:not(.idle) .lacking,
    .idle .how {
        opacity: 0.35;
    }

    .short {
        padding: 2px 5px 3px;
    }

    .short .how {
        gap: 2px;
    }

    .rows {
        gap: 0;
        padding: 1px 4px;
    }

    .one-line {
        display: flex;
        gap: 5px;
        align-items: center;
        justify-content: center;
    }

    .one-line.tiny {
        gap: 3px;
        padding: 0 1px;
    }

    .cell:focus-visible {
        outline: 3px solid var(--cn-hole);
        outline-offset: 1px;
    }

    @media (hover: hover) {
        .cell:not(:disabled, [aria-pressed='true']):hover {
            background: #fff6d4;
        }
    }
</style>
