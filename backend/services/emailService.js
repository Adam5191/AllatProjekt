const { Resend } = require('resend');

const PASSWORD_RESET_FROM = process.env.EMAIL_FROM || 'Allatborze <onboarding@resend.dev>';

async function sendPasswordResetEmail({ email, resetUrl }) {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
        throw new Error('RESEND_API_KEY nincs beállítva.');
    }

    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
        from: PASSWORD_RESET_FROM,
        to: [email],
        subject: 'Jelszó-visszaállítás – Állatbörze',
        text: [
            'Jelszó-visszaállítást kértél az Állatbörze-fiókodhoz.',
            `Az új jelszó beállításához nyisd meg ezt a linket: ${resetUrl}`,
            'A link egy órán át érvényes, és csak egyszer használható.',
            'Ha nem te kérted a visszaállítást, hagyd figyelmen kívül ezt az e-mailt.',
        ].join('\n\n'),
        html: [
            '<div style="font-family:Arial,sans-serif;line-height:1.6;color:#23332d;max-width:560px;margin:0 auto;padding:24px">',
            '<h1 style="color:#17483e;font-size:24px">Állatbörze – jelszó-visszaállítás</h1>',
            '<p>Jelszó-visszaállítást kértél az Állatbörze-fiókodhoz.</p>',
            `<p style="margin:28px 0"><a href="${resetUrl}" style="display:inline-block;background:#17483e;color:#fff;padding:13px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Új jelszó beállítása</a></p>`,
            '<p>A link egy órán át érvényes, és csak egyszer használható.</p>',
            '<p>Ha nem te kérted a visszaállítást, hagyd figyelmen kívül ezt az e-mailt.</p>',
            '</div>',
        ].join(''),
    });

    if (error) {
        throw error;
    }
}

module.exports = { sendPasswordResetEmail };
