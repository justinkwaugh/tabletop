<script lang="ts">
    import { assertExists, type GameAction } from '@tabletop/common'
    import { deedOf } from '$lib/history/deeds.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionWords } from '$lib/words/actionWords.js'
    import Name from '../ui/Name.svelte'
    import Clock from '../ui/Clock.svelte'
    import DeedView from './DeedView.svelte'

    let {
        action,
        named,
        planned = false
    }: { action: GameAction; named: boolean; planned?: boolean } = $props()

    const session = getGameSession()

    const deed = $derived(deedOf(action))
    const words = $derived.by(() => {
        if (deed) return ''
        const told = actionWords(action)
        assertExists(told, `Nothing says what ${action.type} did`)
        return named ? told[0].toLowerCase() + told.slice(1) : told
    })
</script>

<span class="line" class:opens={!named}
    >{#if planned}<Clock
            label="Waits for others"
        />{' '}{/if}{#if named && action.playerId !== undefined}<Name
            playerId={action.playerId}
        />{' '}{/if}
    {#if deed}<DeedView {deed} fill={session.colorOf(action.playerId)} />{:else}{words}{/if}</span
>

<style>
    .line {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 6px;
    }

    .opens :global(.deed) {
        display: inline-block;
    }

    .opens :global(.deed > *) {
        margin-inline: 2px;
        vertical-align: middle;
    }

    .opens :global(.deed)::first-letter {
        text-transform: uppercase;
    }
</style>
