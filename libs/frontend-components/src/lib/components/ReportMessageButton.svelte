<script lang="ts">
    let {
        small = false,
        shown = false,
        onclick
    }: { small?: boolean; shown?: boolean; onclick: () => void } = $props()
</script>

<!-- Shown on the hover of its message, the hover group, or as the message says where there is no hover. -->
<button
    type="button"
    class="absolute right-1 {small
        ? 'top-0 h-5 w-5'
        : 'top-2 h-7 w-7'} flex items-center justify-center rounded-md bg-gray-700 text-gray-300 hover:text-white focus:opacity-100 {shown
        ? 'opacity-100'
        : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100'}"
    title="Report message"
    aria-label="Report message"
    onclick={(event) => {
        event.stopPropagation()
        onclick()
    }}
>
    <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"><path d="M5 21V4"></path><path d="M5 4h11l-2 4 2 4H5"></path></svg
    >
</button>
