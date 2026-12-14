<script lang="ts" module>
    function takenBack(count: number | undefined): string {
        if (count === undefined) return 'A press takes back that action and all after it.'
        return count === 1 ? 'Takes back 1 action.' : `Takes back ${count} actions.`
    }
</script>

<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { GameAction } from '@tabletop/common'
    import { getGameSession } from '$lib/model/gameSessionContext.js'
    import { spanSeveralPlayers } from '$lib/utils/actionPlayers.js'
    import HeaderStepList from './HeaderStepList.svelte'

    let {
        targets,
        id,
        anchor,
        onclose,
        step: told,
        heading = 'Undo up to',
        hint = takenBack,
        width = 340,
        disabled
    }: {
        targets: readonly GameAction[]
        id: string
        anchor: HTMLElement | undefined
        onclose: () => void
        step: Snippet<[action: GameAction, named: boolean]>
        heading?: string
        hint?: (pointedCount: number | undefined) => string
        width?: number
        disabled?: boolean
    } = $props()

    const session = getGameSession()
    const named = $derived(spanSeveralPlayers(targets))
    let pointed: number | undefined = $state()

    function undoThrough(index: number) {
        onclose()
        void session.undoCommittedAction(targets[index])
    }
</script>

<HeaderStepList
    {id}
    {anchor}
    {onclose}
    {heading}
    {width}
    steps={targets}
    key={(action) => action.id}
    disabled={disabled ?? session.busy}
    onpress={undoThrough}
    pressTakesAllBefore
    bind:pointed
>
    {#snippet row(action)}
        {@render told(action, named)}
    {/snippet}
    {#snippet footer()}
        <p class="hint">{hint(pointed === undefined ? undefined : pointed + 1)}</p>
    {/snippet}
</HeaderStepList>

<style>
    .hint {
        flex: 1;
        margin: 0;
        padding: 0 4px;
        color: var(--header-popover-dim, #7d6a58);
        font-size: 0.92em;
    }
</style>
