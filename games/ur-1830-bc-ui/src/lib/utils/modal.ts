import type { Attachment } from 'svelte/attachments'

// A dialog shown modally for as long as it is mounted.
export const modal: Attachment<HTMLDialogElement> = (dialog) => {
    dialog.showModal()
    return () => dialog.close()
}
