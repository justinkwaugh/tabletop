import { Section, Text } from '@react-email/components'
import { ButtonFallback, CardButton, DarkCardEmail, darkStyles } from '../components/darkCard.js'
import { baseLocale, m, type Locale } from '../i18n.js'

export interface PasswordResetProps {
    url: string
    expiresInMinutes: number
    username?: string
    locale: Locale
}

export const PasswordReset = ({ url, expiresInMinutes, username, locale }: PasswordResetProps) => (
    <DarkCardEmail
        locale={locale}
        preview={m.email_password_reset_heading({}, { locale })}
        heading={m.email_password_reset_heading({}, { locale })}
        subline={m.email_password_reset_subline({ minutes: expiresInMinutes }, { locale })}
        footer={
            <>
                {m.email_password_reset_footer({}, { locale })}{' '}
                <ButtonFallback url={url} locale={locale} />
            </>
        }
    >
        {username && (
            <Section style={darkStyles.panel}>
                <Text style={{ ...darkStyles.panelDetail, margin: '0 0 4px' }}>
                    {m.email_password_reset_username_label({}, { locale })}
                </Text>
                <Text style={darkStyles.panelValue}>{username}</Text>
            </Section>
        )}
        <CardButton href={url}>{m.email_password_reset_button({}, { locale })}</CardButton>
    </DarkCardEmail>
)

PasswordReset.PreviewProps = {
    url: 'https://boardtogether.games/email/passwordReset/account.secret?username=Alice',
    expiresInMinutes: 15,
    username: 'Alice',
    locale: baseLocale,
} satisfies PasswordResetProps

export default PasswordReset
