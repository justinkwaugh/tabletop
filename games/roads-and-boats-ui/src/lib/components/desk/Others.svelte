<script lang="ts">
    import {
        TRANSPORTER_NAMES,
        isAloft,
        plain,
        tileOf,
        type PlaceId,
        type TileId,
        type Transporter
    } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { goodsWords } from '$lib/words/goodWords.js'
    import Bed from '../ui/Bed.svelte'
    import Fleet from '../ui/Fleet.svelte'

    let {
        tile,
        places,
        width = 42,
        slot = 13,
        crates = false
    }: {
        tile: TileId
        places?: readonly PlaceId[]
        width?: number
        slot?: number
        crates?: boolean
    } = $props()

    const session = getGameSession()
    const { cargo, exchange } = session

    const here = $derived(
        session.gameState.transporters
            .filter(({ place }) => tileOf(place) === tile)
            .filter(({ place }) => !places || places.includes(place))
            .filter(({ id, aboard }) => aboard === undefined && id !== cargo.hand?.id)
            .filter(({ id }) => !cargo.fellows.some(({ holder }) => holder === id))
            .toSorted((a, b) => Number(isMine(b)) - Number(isMine(a)))
    )

    const riderOf = $derived(({ id }: Transporter) => {
        const rider = session.gameState.passengerOf(id)
        return rider?.id === cargo.hand?.id ? undefined : rider
    })

    function isMine({ playerId }: Transporter): boolean {
        return playerId === session.me?.playerId
    }

    function words(one: Transporter): string {
        const whose = isMine(one) ? 'Your' : `${session.getPlayerName(one.playerId)}’s`
        const rider = riderOf(one)
        const cargo = one.cargo.length > 0 ? goodsWords(plain(one.cargo)) : undefined
        const load = rider ? `a ${TRANSPORTER_NAMES[rider.kind]} on board` : cargo
        return `${whose} ${TRANSPORTER_NAMES[one.kind]}${load ? `, with ${load}` : ''}`
    }
</script>

{#snippet figure(one: Transporter)}
    <Fleet kind={one.kind} fill={session.colorOf(one.playerId)} {width} />
    {@const rider = riderOf(one)}
    {#if crates || rider || one.cargo.length > 0}
        {#snippet passenger()}
            {#if rider}<Fleet
                    kind={rider.kind}
                    fill={session.colorOf(rider.playerId)}
                    width={slot * 2}
                />{/if}
        {/snippet}
        <Bed transporter={one} {slot} passenger={rider ? passenger : undefined} />
    {/if}
    {#if isAloft(one)}<small>In the air</small>{/if}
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
            >{@render figure(one)}<small>Exchange</small></button
        >
    {:else}
        <span class="one" title={words(one)}
            >{@render figure(one)}{#if exchange.isAsked(one)}<small>Offered</small>{/if}</span
        >
    {/if}
{/each}

<style>
    .one {
        display: flex;
        flex: none;
        flex-direction: column;
        align-items: center;
        gap: 1px;
        min-width: 44px;
        min-height: 44px;
        margin-bottom: 5px;
        touch-action: manipulation;
    }

    /* On the horizon the pieces stand in a line, so what is written on one is above it. */
    :global(.sky) .one {
        justify-content: flex-end;
    }

    :global(.sky) small {
        order: -1;
        margin: 0 0 4px;
    }

    button:focus-visible {
        outline: 3px solid #fff;
        outline-offset: 1px;
    }

    small {
        margin-top: 5px;
        padding: 3px 6px 4px;
        border: 2px solid var(--rb-ink);
        border-radius: 3px;
        font-size: 14px;
        font-weight: 800;
        line-height: 1;
        background: var(--rb-paper);
    }

    span small {
        border-width: 1.5px;
        font-weight: 700;
    }
</style>
