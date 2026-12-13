import type { Attachment } from 'svelte/attachments'

export const modal: Attachment<HTMLDialogElement> = (dialog) => {
    dialog.showModal()
    return () => dialog.close()
}
