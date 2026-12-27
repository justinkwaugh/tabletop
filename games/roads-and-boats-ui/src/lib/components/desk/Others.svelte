<script lang="ts">
    import {
        TRANSPORTER_NAMES,
        plain,
        type TileId,
        type Transporter
    } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { goodsWords } from '$lib/words/goodWords.js'
    import Bed from '../ui/Bed.svelte'
    import Fleet from '../ui/Fleet.svelte'

    // Every transporter on the tile but the one in hand, each with its load under it.
    let { tile, large = false }: { tile: TileId; large?: boolean } = $props()

    const session = getGameSession()
    const { cargo, exchange } = session

    const here = $derived(
        session.gameState
            .transportersOn(tile)
            .filter(({ id, aboard }) => !cargo.hand || ![id, aboard].includes(cargo.hand.id))
            .toSorted((a, b) => Number(isMine(b)) - Number(isMine(a)))
    )

    function isMine({ playerId }: Transporter): boolean {
        return playerId === session.me?.playerId
    }

    function words(one: Transporter): string {
        const whose = isMine(one) ? 'Your' : `${session.getPlayerName(one.playerId)}’s`
        const load = one.cargo.length > 0 ? `, with ${goodsWords(plain(one.cargo))}` : ''
        return `${whose} ${TRANSPORTER_NAMES[one.kind]}${load}`
    }
</script>

{#snippet figure(one: Transporter)}
    <Fleet kind={one.kind} fill={session.colorOf(one.playerId)} width={large ? 58 : 42} />
    {#if large || one.cargo.length > 0}<Bed transporter={one} slot={large ? 24 : 13} />{/if}
    {#if one.aboard !== undefined}<small>On board</small>{/if}
{/snippet}

{#each here as one (one.id)}
    {#if isMine(one) && session.acting}
        <button
            type="button"
            class="one"
            aria-label="Choose {words(one).toLowerCase()}"
            title={words(one)}
            onclick={() => cargo.take(one)}>{@render figure(one)}</button
        >
    {:else if exchange.partners.includes(one) && !exchange.isAsked(one)}
        <button
            type="button"
            class="one asks"
            aria-label="Exchange with {session.getPlayerName(one.playerId)}"
            onclick={() => exchange.turnTo(one)}
            ><span class="figure">{@render figure(one)}</span>Exchange</button
        >
    {:else}
        <span class="one" title={words(one)}
            >{@render figure(one)}{#if exchange.isAsked(one)}<small>Asked</small>{/if}</span
        >
    {/if}
{/each}

<style>
    .one,
    .figure {
        display: flex;
        flex: none;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        gap: 1px;
    }

    .one {
        min-width: 44px;
        min-height: 44px;
        margin-bottom: 5px;
        touch-action: manipulation;
    }

    .asks {
        flex-direction: row;
        align-items: center;
        gap: 6px;
        padding: 2px 8px 2px 5px;
        border: 2px solid var(--rb-ink);
        border-radius: 3px;
        font-size: 15.5px;
        font-weight: 800;
        background: var(--rb-paper);
    }

    :global(.strip) .asks {
        flex-direction: column;
        justify-content: flex-end;
        gap: 1px;
        padding: 2px 5px;
        font-size: 14px;
    }

    button:focus-visible {
        outline: 3px solid #fff;
        outline-offset: 1px;
    }

    small {
        padding: 0 4px;
        border: 1.5px solid var(--rb-ink);
        border-radius: 3px;
        font-size: 13px;
        font-weight: 700;
        background: var(--rb-paper);
    }
</style>
