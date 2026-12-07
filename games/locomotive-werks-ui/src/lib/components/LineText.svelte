<script lang="ts">
    import type { HistoryLine } from '$lib/utils/describeAction.js'
    import DieChange from './DieChange.svelte'
    import LocoName from './LocoName.svelte'
    import SaleDie from './SaleDie.svelte'

    // A History line's words, as History and the waiting box write them: text with the
    // locomotive's square and name, a sale's die change, a pip die and a separating dot spliced in.
    let { line, dieSize = 15 }: { line: HistoryLine; dieSize?: number } = $props()
</script>

{#each line.text as part, index (index)}{#if typeof part === 'string'}<span>{part}</span
        >{:else if 'locomotiveId' in part}<LocoName
            locomotiveId={part.locomotiveId}
            quiet={line.quiet === true}
        />{:else if 'sale' in part}<DieChange
            plan={part.sale}
            size={dieSize}
        />{:else if 'die' in part}<SaleDie face={part.die} size={dieSize} />{:else}<span class="dot"
            >·</span
        >{/if}{/each}

<style>
    .dot {
        color: #7d8d99;
        font-style: normal;
    }
</style>
