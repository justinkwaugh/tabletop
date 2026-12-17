<script lang="ts">
    import PrivateSwatch from './PrivateSwatch.svelte'
    import { leadingWord, type PrivateSwatchParts } from './privateSwatchText.js'

    let { text, parts }: { text: string; parts: PrivateSwatchParts } = $props()
</script>

{#each parts(text) as part, index (index)}{#if part.color}{@const [lead, rest] = leadingWord(
            part.text
        )}<span class="lead"><PrivateSwatch color={part.color} />{lead}</span
        >{rest}{:else}{part.text}{/if}{/each}

<style>
    .lead {
        white-space: nowrap;
    }
</style>
