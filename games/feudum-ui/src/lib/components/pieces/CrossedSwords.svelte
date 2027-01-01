<script lang="ts">
    import WeaponPicture from './WeaponPicture.svelte'

    /** R-4.8 */
    let { size = 24, x = 0, y = 0 }: { size?: number; x?: number; y?: number } = $props()
</script>

<g role="img" aria-label="crossed swords" data-crossed-swords>
    <WeaponPicture weapon="longsword" {size} {x} {y} />
    <WeaponPicture weapon="longsword" {size} {x} {y} mirrored />
</g>
