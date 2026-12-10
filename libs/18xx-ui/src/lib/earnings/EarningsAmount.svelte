<script lang="ts">
    import './earningsMarks.css'
    import { EarningsMarkGlyphs, earningsMarkSuffix, type EarningsMark } from './earningsMark.js'
    let { amount, mark }: { amount: string; mark: EarningsMark | undefined } = $props()
    const glyph = $derived(mark && EarningsMarkGlyphs[mark])
</script>

<span class={mark && `earnings-mark-${mark}`}
    >{amount}{#if glyph}<span class="earnings-mark-glyph" aria-hidden="true">{glyph}</span
        >{/if}{#if mark}<span class="earnings-mark-words">{earningsMarkSuffix(mark)}</span
        >{/if}</span
>
