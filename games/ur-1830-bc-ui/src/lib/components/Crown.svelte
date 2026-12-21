<!--
    The monarch's crown, drawn rather than typed: the ♛ character is in none of the game's fonts,
    and some browsers show a missing-glyph box instead of falling back to a system font.
-->
<script lang="ts">
    let { label }: { label?: string } = $props()
</script>

<svg
    class="crown"
    viewBox="0 0 16 16"
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : 'true'}
>
    <path
        d="M2 11.5 1.5 4.5 5.2 7.4 8 2.5l2.8 4.9 3.7-2.9-.5 7z M2.2 12.8h11.6v1.7H2.2z"
        fill="currentColor"
    ></path>
</svg>

<style>
    .crown {
        display: inline-block;
        flex: none;
        width: 1em;
        height: 1em;
        vertical-align: -0.12em;
    }
</style>
