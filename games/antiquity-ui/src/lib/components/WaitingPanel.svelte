<script lang="ts">
    import { MachineState } from '@tabletop/antiquity'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionWords } from '$lib/words/actionWords.js'
    import EntryLine from './EntryLine.svelte'
    import HistoryRow from './HistoryRow.svelte'
    import Offers from './Offers.svelte'
    import PanelFrame from './PanelFrame.svelte'
    import Who from './Who.svelte'

    const session = getGameSession()

    const DOING: Partial<Record<MachineState, { one: string; many: string }>> = {
        [MachineState.PlacingCities]: { one: 'is founding a city', many: 'are founding cities' },
        [MachineState.BuildingCities]: { one: 'is building', many: 'are building' },
        [MachineState.WorkingCountryside]: {
            one: 'is working in the countryside',
            many: 'are working in the countryside'
        },
        [MachineState.StoringGoods]: { one: 'is storing goods', many: 'are storing goods' },
        [MachineState.Exploring]: { one: 'is exploring', many: 'are exploring' },
        [MachineState.BuryingFamine]: { one: 'is digging graves', many: 'are digging graves' },
        [MachineState.Polluting]: { one: 'is polluting', many: 'are polluting' }
    }

    const RECENT = 4
    const active = $derived(session.gameState.activePlayerIds)
    const doing = $derived(DOING[session.machineState])
    const step = $derived(session.isViewingHistory ? session.latestStep : undefined)
    const latest = $derived(
        historyEntries(step ?? session.actions)
            .slice(step ? 0 : -RECENT)
            .toReversed()
    )
    // Some moves leave no entry of their own, and what others do in their cities is secret.
    const plain = $derived.by(() => {
        const action = step?.at(-1)
        if (action?.playerId === undefined || historyEntries([action]).length > 0) return undefined
        const words = actionWords(action) ?? 'Worked on their cities'
        return {
            playerId: action.playerId,
            words: words.charAt(0).toLowerCase() + words.slice(1)
        }
    })
    const title = $derived.by(() => {
        if (session.isViewingHistory) return 'What had just happened'
        if (!doing) return 'The round goes on'
        if (active.length === 1) return `${session.getPlayerName(active[0])} ${doing.one}`
        return `The others ${doing.many}`
    })
</script>

{#snippet head()}
    {#if !session.isViewingHistory && active.length > 1}
        <p class="active">
            {#each active as playerId (playerId)}<Who {playerId} />{/each}
        </p>
    {/if}
{/snippet}

<PanelFrame {title} {head}>
    {#if !session.isViewingHistory}<Offers />{/if}
    <div class="latest">
        {#if plain}
            <div class="entry">
                <HistoryRow playerId={plain.playerId}>{plain.words}</HistoryRow>
            </div>
        {/if}
        {#each latest as entry (entry.id)}
            <div class="entry"><EntryLine {entry} /></div>
        {:else}
            {#if !plain}
                <p class="none">Every player founds a city before the first round.</p>
            {/if}
        {/each}
    </div>
</PanelFrame>

<style>
    .active {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 14px;
        margin: 4px 0 0;
    }

    .latest {
        padding: 0 4px;
        font-size: 15.5px;
        line-height: 1.3;
    }

    .entry {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
        padding: 8px 0 9px;
        border-bottom: 1px solid var(--aq-rule);
    }

    .entry:last-child {
        border-bottom: 0;
    }

    .none {
        margin: 4px 0;
    }
</style>
