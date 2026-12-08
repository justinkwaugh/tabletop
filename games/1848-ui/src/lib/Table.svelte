<script lang="ts">
    import { createRouteWorker } from './routeWorker.js'
    import type { GameSession } from '@tabletop/frontend-components'
    import type { HydratedState1848, State1848 } from '@tabletop/1848'
    import {
        DescendingSaleLots,
        GameTable,
        OperatingActions,
        type TitleActionDescription
    } from '@tabletop/18xx-ui'
    import BankOfEngland from './BankOfEngland.svelte'
    import TitleActions from './TitleActions.svelte'
    import { describe1848Action } from './history.js'
    import { requireSession1848 } from './session.svelte.js'
    let { gameSession }: { gameSession: GameSession<State1848, HydratedState1848> } = $props()
    const session = $derived(requireSession1848(gameSession))

    const privateOperationDescription = () => undefined
    const historyDescription: TitleActionDescription = (action, { companyName, place }, shared) =>
        describe1848Action(
            action,
            {
                companyName,
                place,
                playerName: (id) => session.getPlayerName(id),
                bankName: 'Bank'
            },
            session.presentation.money,
            shared
        )
</script>

{#snippet bankOfEngland(reveal: (locationId: string) => void)}<BankOfEngland
        {session}
        {reveal}
    />{/snippet}

<GameTable
    {session}
    {privateOperationDescription}
    {createRouteWorker}
    {historyDescription}
    boardPanel={{ label: 'Bank of England', content: bankOfEngland }}
>
    {#snippet actions(_focusLocation, focusRoute)}
        {#if session.descendingSale.active}
            <DescendingSaleLots {session} />
        {:else if session.tasmaniaForced}
            <TitleActions {session} />
        {:else}
            <TitleActions {session} />
            <OperatingActions {privateOperationDescription} onFocusRoute={focusRoute} {session} />
        {/if}
    {/snippet}
</GameTable>
