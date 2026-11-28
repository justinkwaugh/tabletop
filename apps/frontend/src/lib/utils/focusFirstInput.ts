export function focusFirstInput(element: HTMLElement) {
    element.querySelector('input')?.focus()
}

export function focusFirstEmptyInput(element: HTMLElement) {
    const inputs = [...element.querySelectorAll('input')]
    const target = inputs.find((input) => !input.value) ?? inputs[0]
    target?.focus()
}
