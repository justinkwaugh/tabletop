import type { MoneyFormat } from '@tabletop/18xx'

export { moneyFormat, type MoneyFormat } from '@tabletop/18xx'

export function currencyAffixes(money: MoneyFormat): { before: string; after: string } {
    const [before = '', after = ''] = money(0).split('0')
    return { before, after }
}

export function cashText(money: MoneyFormat, cash: number | 'unlimited' | undefined): string {
    return cash === undefined ? '—' : cash === 'unlimited' ? '∞' : money(cash)
}

/** An amount with its sign before the currency, such as −ƒ100 for a charge. */
export function signedMoney(money: MoneyFormat, amount: number): string {
    return amount < 0 ? `−${money(-amount)}` : money(amount)
}

export function optionalMoney(money: MoneyFormat, amount: number | undefined): string {
    return amount === undefined ? '' : money(amount)
}
