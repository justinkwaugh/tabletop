<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Clock from '../ui/Clock.svelte'

    const session = getGameSession()
    const { wonder } = session

    type Price = { readonly cost: number; readonly state: 'planned' | 'now' | 'next' }

    // The latest planned bricks, and at least the price of one more.
    const [MOST, MOST_PLANNED] = [3, 2]
    const prices = $derived.by((): Price[] => {
        const planned = wonder.planned.slice(-MOST_PLANNED)
        const goesOn = wonder.canLay && !wonder.isAsked
        const more = Array.from({ length: MOST - planned.length }, (_, index): Price => ({
            cost: wonder.cost + index,
            state: index === 0 && goesOn ? 'now' : 'next'
        }))
        return [...planned.map(({ cost }): Price => ({ cost, state: 'planned' })), ...more]
    })
    const fill = $derived(session.colorOf(session.me?.playerId))
</script>

<ol aria-label="What bricks cost">
    {#each prices as { cost, state } (cost)}
        <li class={state}>
            <i style:background={state === 'next' ? undefined : fill}
                >{#if state === 'planned'}<Clock size={15} label="Planned" />{/if}</i
            >
            {cost}
            {cost === 1 ? 'good' : 'goods'}
        </li>
    {/each}
</ol>

<style>
    ol {
        display: flex;
        gap: 2px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: grid;
        justify-items: center;
        gap: 4px;
        min-width: 58px;
        padding: 5px 5px 4px;
        border-radius: 4px;
        font: 900 16px/1 var(--rb-cut);
        white-space: nowrap;
    }

    .next {
        color: var(--rb-off);
    }

    .now {
        color: var(--rb-paper);
        background: var(--rb-ink);
    }

    i {
        display: grid;
        place-items: center;
        width: 40px;
        height: 18px;
        border: 2px solid currentColor;
        border-radius: 3px;
    }

    .now i {
        border-color: #fff;
    }
</style>
