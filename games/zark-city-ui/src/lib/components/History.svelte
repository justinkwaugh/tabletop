<script lang="ts">
    import { History } from '@tabletop/card-territory-ui'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { describeAction, describeStep } from '$lib/history/describe.js'
    import HistoryLine from './HistoryLine.svelte'

    const session = getGameSession()
</script>

<History
    rules={session.historyRules}
    describeAction={(action) => describeAction(action, session.describer)}
    describeStep={(action) => describeStep(action, session.describer)}
    actionCoins={() => []}
>
    {#snippet line(step)}<HistoryLine {step} />{/snippet}
</History>
