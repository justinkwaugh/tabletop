<script lang="ts">
    import { storageCapacity } from '@tabletop/antiquity'
    import { canExchange } from '$lib/model/payment.js'
    import type { Shelf } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { BUILDING_WORDS } from '$lib/words/buildingWords.js'
    import { counted } from '$lib/words/goodWords.js'
    import { cityPrompt, dealWords } from '$lib/words/prompts.js'
    import { SAINT_WORDS } from '$lib/words/saintWords.js'
    import BuildingNote from '../BuildingNote.svelte'
    import BuildingState from '../BuildingState.svelte'
    import MainButton from '../MainButton.svelte'
    import PanelFrame from '../PanelFrame.svelte'
    import Payment from '../Payment.svelte'
    import PiecesAside from '../PiecesAside.svelte'
    import RoundForecast from '../RoundForecast.svelte'
    import RoundRecap from '../RoundRecap.svelte'
    import SaintName from '../SaintName.svelte'

    const session = getGameSession()
    const { city, market } = session

    const free = $derived(city.men?.free ?? 0)
    const home = $derived(session.tool === undefined)
    const guest = $derived(session.host.playerId !== session.me?.playerId)
    const away = $derived(session.place !== 'cities')
    const waiting = $derived(market.offersToMe.length)
    const prompt = $derived.by(() => {
        if (!home || away || session.shelf === 'build') return cityPrompt(session)
        if (session.shelf === 'trade') {
            if (waiting > 0) return `${counted(waiting, 'offer')} to answer`
            return market.anyone ? 'Choose who to trade with' : 'Nobody to trade with now'
        }
        if (guest) return 'Choose a building to look at'
        if (city.hasWork) return 'Choose where to send men'
        if (city.hasMenToRecall) return 'Choose a man to take back'
        if (city.men?.total === 0) return 'You have no men yet'
        return free === 0 ? 'All your men are sent' : 'No building needs a man'
    })

    const looked = $derived(city.looked)
    const choosing = $derived(!city.draft && !market.isDealing && city.inHand === undefined)
    const shelves: { shelf: Shelf | undefined; name: string }[] = $derived([
        { shelf: undefined, name: 'Send men' },
        { shelf: 'build', name: 'Build' },
        { shelf: 'trade', name: 'Trade' }
    ])
</script>

{#snippet brief()}
    {#if city.draft}
        {#if city.aside.length > 0}
            <div class="tray"><PiecesAside /></div>
        {:else if city.rearrangeProblem}
            <b class="hurt">{city.rearrangeProblem}</b>
        {:else}
            Choose a building or a grave to take out. Everything goes back, into any of your cities.
        {/if}
    {:else if market.isDealing}
        {dealWords(session)}
    {:else if looked}
        <BuildingNote building={looked} acts={false} />
    {:else if city.inHand !== undefined}
        {#if city.choosesSaint}
            {#if city.saint}<SaintName saint={city.saint} />
                {SAINT_WORDS[city.saint].aim} to win.{:else}Each has a wish and a gift.{/if}
        {:else if city.spot?.size}
            <b>Keeps {counted(storageCapacity(city.spot.size), 'good')}</b> while a man works there.
        {:else if city.laysOut}
            Any rectangle of an even number of squares. Each square keeps one good.
        {:else}
            {BUILDING_WORDS[city.inHand].use}
        {/if}
        <Payment
            payment={city.payment}
            short={city.short}
            exchangeable={(index) =>
                city.estate !== undefined &&
                city.payment !== undefined &&
                canExchange(city.cost, city.estate.goods, city.payment, index)}
            onexchange={(index) => city.exchange(index)}
        />
    {:else}
        {#if city.clearable > 0}
            <p class="clear"><b>Choose {counted(city.clearable, 'more grave')} to clear.</b></p>
        {:else}
            <RoundRecap brief />
        {/if}
        {#if city.forecast}<RoundForecast forecast={city.forecast} />{/if}
    {/if}
{/snippet}

{#snippet foot()}
    {#if city.draft}
        <MainButton
            label="Keep this order"
            note={city.draft.gravesAside > 0
                ? `${counted(city.draft.gravesAside, 'grave')} to put back`
                : undefined}
            disabled={city.rearrangeProblem !== undefined || session.busy}
            onclick={() => city.commitRearranging()}
        />
    {:else if market.isDealing}
        <MainButton
            label={market.withBank ? 'Trade' : 'Make the offer'}
            disabled={market.problem !== undefined || session.busy}
            onclick={() => market.commit()}
        />
    {:else if looked && city.canMan && city.needsMan(looked)}
        <MainButton
            label="Send a man"
            disabled={session.busy}
            onclick={() => city.sendMan(looked)}
        />
    {:else}
        <MainButton
            label="Finish"
            note={free > 0 && city.canMan ? counted(free, 'man idle', 'men idle') : undefined}
            disabled={!city.canFinish || session.busy}
            onclick={() => city.finish()}
        />
    {/if}
{/snippet}

{#snippet tabs()}
    <div class="shelves" role="group" aria-label="What to show">
        {#each shelves as { shelf, name } (name)}
            <button
                type="button"
                class:board={shelf === undefined}
                aria-pressed={!away && !guest && session.shelf === shelf}
                onclick={() => session.browse(shelf)}
                >{name}{#if shelf === 'trade' && waiting > 0}<span
                        class="waiting"
                        aria-label="{counted(waiting, 'offer')} to you">{waiting}</span
                    >{/if}</button
            >
        {/each}
    </div>
{/snippet}

{#snippet aside()}
    {#if looked}<BuildingState building={looked} />{/if}
{/snippet}

<PanelFrame
    title={prompt}
    {aside}
    {brief}
    foot={!city.draft && city.inHand !== undefined ? undefined : foot}
    tabs={choosing ? tabs : undefined}
    least={120}
/>

<style>
    .tray {
        clear: both;
    }

    .clear {
        margin: 0;
    }

    .hurt {
        color: var(--aq-rubric);
    }

    /* The open one has the color of what it opens, and covers the line between them. */
    .shelves {
        display: flex;
        flex: none;
        margin-bottom: -1px;
        padding-inline: 8px;
    }

    .shelves button {
        flex: 0 1 150px;
        min-height: 42px;
        border-radius: 4px 4px 0 0;
        font-family: var(--aq-display);
        font-size: 18.5px;
        font-weight: 600;
        font-variation-settings: 'opsz' 11;
        white-space: nowrap;
        color: var(--aq-ink);
    }

    .shelves button[aria-pressed='true'] {
        color: var(--aq-on-table);
        background: var(--aq-table);
    }

    .shelves .board[aria-pressed='true'] {
        background: var(--aq-table-deep);
    }

    @container dock (width < 300px) {
        .shelves button {
            font-size: 17px;
        }
    }

    @media (height < 480px) and (orientation: landscape) {
        .shelves {
            flex-direction: column;
            grid-area: 3 / 1;
            position: sticky;
            bottom: 0;
            align-self: end;
            margin: 0;
            padding: 0 0 4px;
            background: var(--aq-paper);
        }

        .shelves button {
            flex: none;
            min-height: 32px;
            padding-inline: 12px;
            border-radius: 0 4px 4px 0;
            text-align: left;
        }

        @container dock (width < 190px) {
            .shelves button {
                padding-inline: 8px;
                font-size: 15px;
            }
        }
    }

    .waiting {
        display: inline-grid;
        place-items: center;
        min-width: 19px;
        height: 19px;
        margin-left: 6px;
        border-radius: 10px;
        font-family: var(--aq-body);
        font-size: 13.5px;
        color: var(--aq-paper-bright);
        background: var(--aq-rubric);
    }
</style>
