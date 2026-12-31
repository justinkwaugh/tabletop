<script lang="ts">
    import { untrack } from 'svelte'
    import { GameSession } from '@tabletop/frontend-components'
    import { assert } from '@tabletop/common'
    import type { HydratedZarcanaGameState, ZarcanaProjectedState } from '@tabletop/zarcana'
    import { autoMinionsToggle, setTableSession, TableFrame } from '@tabletop/card-territory-ui'
    import { ZarcanaGameSession } from '$lib/model/session.svelte.js'
    import { setGameSession } from '$lib/model/sessionContext.svelte.js'
    import { useZarcanaCards } from '$lib/board/cardFaces.js'
    import ActionPanel from './ActionPanel.svelte'
    import History from './History.svelte'
    import PlayersPanel from './PlayersPanel.svelte'
    import PowerGuide from './PowerGuide.svelte'
    import WallTray from './WallTray.svelte'

    useZarcanaCards()

    let {
        gameSession
    }: { gameSession: GameSession<ZarcanaProjectedState, HydratedZarcanaGameState> } = $props()
    const mounted = untrack(() => gameSession)
    assert(mounted instanceof ZarcanaGameSession, 'Zarcana needs its own game session')
    setGameSession(mounted)
    setTableSession(mounted)

    const extraToggles = [autoMinionsToggle(mounted)]
</script>

<TableFrame {extraToggles}>
    {#snippet guide()}<PowerGuide />{/snippet}
    {#snippet tray()}<WallTray />{/snippet}
    {#snippet actionPanel()}<ActionPanel />{/snippet}
    {#snippet players(onopen)}<PlayersPanel {onopen} />{/snippet}
    {#snippet log()}<History />{/snippet}
</TableFrame>
