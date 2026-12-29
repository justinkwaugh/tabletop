<script lang="ts">
    import { lineBreaks } from '../words/lineBreaks.js'

    // A prompt's words, broken over lines only between its pieces (lineBreaks): inside one only
    // where it is longer than the line.
    let { text }: { text: string } = $props()
</script>

<span class="words"
    >{#each lineBreaks(text) as piece, index (index)}{index > 0 ? ' ' : ''}<span class="piece"
            >{piece}</span
        >{/each}</span
>
