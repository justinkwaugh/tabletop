<script lang="ts" module>
    import type { Good, Goods } from '@tabletop/roads-and-boats'

    export type Side = {
        readonly key: string
        readonly title: string
        readonly from?: string
        readonly home?: string
        readonly stock: Goods
        readonly given: Goods
        readonly verb: string
        readonly add: (good: Good) => void
        readonly back: (good: Good) => void
    }
</script>

<script lang="ts">
    import { countIn, totalIn } from '@tabletop/roads-and-boats'
    import { byWorth } from '$lib/model/worth.js'
    import Holder from '../ui/Holder.svelte'
    import Home from '../ui/Home.svelte'
    import Pile from '../ui/Pile.svelte'
    import Crate from './Crate.svelte'

    // What each side has, and the crate it puts its part of the bargain into.
    let {
        sides,
        verb,
        can,
        onpress
    }: {
        sides: readonly Side[]
        verb: string
        can: boolean
        onpress: () => void
    } = $props()
</script>

<div class="barter">
    <div class="sides">
        {#each sides as { key, title, from, home, stock, given, verb: does, add, back } (key)}
            <div class="party" role="group" aria-label={title}>
                <span class="who">
                    {#if from}<Holder holder={from} width={34} />{/if}
                    {#if home}<Home playerId={home} size={25} />{/if}
                    <small>{title}</small>
                </span>
                <div class="stock">
                    {#each byWorth(stock) as { good, count } (good)}
                        {@const left = count - countIn(given, good)}
                        <Pile
                            {good}
                            count={Math.max(1, left)}
                            size={40}
                            verb={does}
                            can={left > 0}
                            onpress={() => add(good)}
                        />
                    {:else}<span class="none">Nothing</span>{/each}
                </div>
                <div class="given">
                    <Crate
                        goods={given}
                        slots={Math.max(2, totalIn(given))}
                        size={36}
                        verb="Take back"
                        onpress={back}
                    />
                </div>
            </div>
        {/each}
    </div>
    <button type="button" class="rb-button" class:ink={can} disabled={!can} onclick={onpress}
        >{verb}</button
    >
</div>

<style>
    .barter {
        display: flex;
        align-items: stretch;
        gap: 9px;
        min-height: var(--rb-strip-least, 118px);
        padding: 9px;
    }

    .sides {
        display: flex;
        flex: 1;
        flex-direction: column;
        justify-content: space-evenly;
        gap: 9px;
        min-width: 0;
    }

    .party {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .who {
        display: grid;
        flex: 0 0 52px;
        justify-items: center;
        gap: 1px;
        padding: 3px 1px 2px;
        border: 1.5px solid var(--rb-ink);
        border-radius: 3px;
        background: var(--rb-paper);
    }

    small {
        overflow: hidden;
        max-width: 48px;
        font-size: 14px;
        font-weight: 700;
        line-height: 1;
        text-align: center;
    }

    .stock {
        display: flex;
        flex: 1;
        gap: 12px;
        min-width: 0;
        padding: 5px 9px 9px 5px;
        overflow-x: auto;
        scrollbar-width: none;
    }

    .given {
        flex: none;
        max-width: 41%;
    }

    .none {
        padding: 5px 9px;
        border: 1.5px solid var(--rb-ink);
        border-radius: 3px;
        font-size: 15px;
        font-weight: 700;
        background: var(--rb-paper);
    }

    :global(.rb-plot) .barter {
        flex-direction: column;
        padding: 14px 11px;
    }

    :global(.rb-plot) .sides {
        flex: none;
        gap: 14px;
    }

    :global(.rb-plot) .party {
        flex-wrap: wrap;
    }

    :global(.rb-plot) .stock {
        flex-wrap: wrap;
        overflow: visible;
    }

    :global(.rb-plot) .given {
        max-width: none;
        margin: 0 4px 0 auto;
    }
</style>
