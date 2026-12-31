<script lang="ts">
    // Every look drawn live, for scripts/render-looks.mjs to save as bitmaps. Not part of the game.
    import { LOOK_SCALE, lookBox, PYRAMID_LOOKS } from '$lib/board/looks.js'
    import Pyramid from '$lib/components/Pyramid.svelte'
</script>

{#each PYRAMID_LOOKS as look (look.name)}
    {@const box = lookBox(look)}
    <svg
        xmlns="http://www.w3.org/2000/svg"
        data-look={look.name}
        data-scale={LOOK_SCALE}
        viewBox="{box.x} {box.y} {box.width} {box.height}"
        width={box.width * 4}
        height={box.height * 4}
    >
        <Pyramid
            color={look.color}
            size={look.size}
            pose={look.pose}
            view={look.view}
            front={look.front}
        />
    </svg>
{/each}
