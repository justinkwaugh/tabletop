<script lang="ts">
    import PlaceText from '../places/PlaceText.svelte'
    import PrivateSwatchText from '../privates/PrivateSwatchText.svelte'
    import type { PrivateSwatchParts } from '../privates/privateSwatchText.js'

    let { text, privateParts }: { text: string; privateParts: PrivateSwatchParts } = $props()
</script>

<PlaceText {text}
    >{#snippet plain(segment: string)}<PrivateSwatchText
            text={segment}
            parts={privateParts}
        />{/snippet}</PlaceText
>
