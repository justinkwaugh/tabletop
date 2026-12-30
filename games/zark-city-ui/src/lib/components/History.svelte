<script lang="ts">
    import { History } from '@tabletop/card-territory-ui'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { describeAction, describeStep } from '$lib/history/describe.js'
    import HistoryLine from './HistoryLine.svelte'

    const session = getGameSession()
    const nameOf = (factionId: number) => session.factionLabel(factionId)
</script>

<History
    rules={session.historyRules}
    describeAction={(action) => describeAction(action, nameOf)}
    describeStep={(action) => describeStep(action, nameOf)}
    actionCoins={() => []}
>
    {#snippet line(step)}<HistoryLine {step} />{/snippet}
</History>
