<script lang="ts">
    import type { ChoicePicture } from '@tabletop/common'

    let { picture, name, caption }: { picture: ChoicePicture; name: string; caption?: string } =
        $props()
</script>

<figure class="w-full">
    {#key picture.url}
        <img src={picture.url} alt={name} class="h-64 w-full object-contain" />
    {/key}
    {#if caption}
        <figcaption class="mt-2 text-center text-xs leading-tight text-gray-400">
            {caption}
        </figcaption>
    {/if}
</figure>
