<script lang="ts">
    import { MachineState } from '@tabletop/horseless-carriage'
    import EntrySlip from '$lib/history/EntrySlip.svelte'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { listed } from '$lib/words/counted.js'
    import BeltGroup from './BeltGroup.svelte'
    import Step from './Step.svelte'
    import Who from './Who.svelte'

    const session = getGameSession()
    const { works } = session

    type Telling = { lines: string[]; short: string; doing: string }
    const TELLINGS: Partial<Record<MachineState, Telling>> = {
        [MachineState.Building]: {
            lines: ['Rivals', 'at', 'work'],
            short: 'At work',
            doing: 'building'
        },
        [MachineState.Researching]: {
            lines: ['Research', 'under', 'way'],
            short: 'Research',
            doing: 'researching'
        },
        [MachineState.Selling]: {
            lines: ['Rivals', 'sell', 'cars'],
            short: 'Sales',
            doing: 'selling cars'
        },
        [MachineState.PlayingCards]: {
            lines: ['Rivals', 'choose', 'cards'],
            short: 'Choosing cards',
            doing: 'choosing a card'
        }
    }
    const RECENT = 6
    const active = $derived(session.gameState.activePlayerIds)
    const latest = $derived(
        historyEntries(session.isViewingHistory ? session.latestStep : session.actions)
            .filter(({ kind }) => kind !== 'year')
            .slice(session.isViewingHistory ? 0 : -RECENT)
            .toReversed()
    )
    const telling = $derived.by((): Telling => {
        if (session.isViewingHistory) {
            return { lines: ['Looking', 'back'], short: 'Looking back', doing: '' }
        }
        if (works.waiting)
            return { lines: ['Your', 'plan is', 'ready'], short: 'Plan ready', doing: '' }
        return (
            TELLINGS[session.machineState] ?? {
                lines: ['One', 'moment'],
                short: 'One moment',
                doing: ''
            }
        )
    })
    const prompt = $derived.by(() => {
        if (session.isViewingHistory) return 'You are viewing an earlier point in the game.'
        if (works.waiting) {
            const ahead = session.ahead.map((playerId) => session.getPlayerName(playerId))
            return ahead.length > 0
                ? `You can change it until ${listed(ahead)} ${ahead.length === 1 ? 'has' : 'have'} finished building.`
                : undefined
        }
        if (active.length === 0) return undefined
        return active.length === 1
            ? `${session.getPlayerName(active[0])} is ${telling.doing}.`
            : `The other players are ${telling.doing}.`
    })
    // The order in which everyone still gets their turn in this step.
    const order = $derived.by(() => {
        if (session.isViewingHistory || session.gameState.result) return []
        const { machineState, gameState } = session
        if (machineState === MachineState.Selling) return gameState.salesOrder
        return machineState === MachineState.Researching ? gameState.engineeringOrder : []
    })
</script>

<Step headline={telling.lines} short={telling.short} {prompt}>
    {#snippet buttons()}
        {#if works.waiting}
            <button
                type="button"
                class="hc-button"
                disabled={session.busy}
                onclick={() => works.withdraw()}>Change my plan</button
            >
        {/if}
    {/snippet}
    {#snippet aside()}
        {#if order.length > 0}
            <ol class="hc-plate">
                {#each order as playerId, place (playerId)}
                    <li class:now={active.includes(playerId)}>
                        <span>{place + 1}</span><Who {playerId} size={21} />
                    </li>
                {/each}
            </ol>
        {/if}
    {/snippet}
    {#snippet belt()}
        {#if latest.length > 0}<BeltGroup
                title={session.isViewingHistory ? 'What just happened' : 'Latest events'}
            >
                {#each latest as entry (entry.id)}
                    <EntrySlip {entry} ticket />
                {/each}
            </BeltGroup>{/if}
    {/snippet}
</Step>

<style>
    ol {
        min-width: 250px;
        max-width: 100%;
        margin: 0;
        padding: 0;
        overflow: hidden;
        list-style: none;
    }

    li {
        display: flex;
        gap: 10px;
        align-items: center;
        min-width: 0;
        padding: 5px 12px;
        font-size: 17px;
    }

    li + li {
        border-top: 2px solid var(--hc-ink);
    }

    li span:first-child {
        flex: none;
        width: 15px;
        font-family: var(--hc-display);
        font-size: 15px;
    }

    .now {
        background: var(--hc-gold);
    }
</style>
