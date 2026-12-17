<script lang="ts">
    import './earningsMarks.css'
    import { EarningsMarkGlyphs, EarningsMarkWords, type EarningsMark } from './earningsMark.js'
    let { marks }: { marks: readonly EarningsMark[] } = $props()
</script>

{#each marks as mark, index (mark)}{#if index}{' · '}{/if}<span class="earnings-mark-{mark}"
        >{EarningsMarkGlyphs[mark] ?? 'Red'}</span
    >: {EarningsMarkWords[mark]}{/each}
