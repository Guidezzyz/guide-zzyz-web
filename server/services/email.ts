interface VerificationEmailInput {
  to: string;
  code: string;
  expiresInMinutes: number;
  purpose?: 'register' | 'password_reset';
}

export async function sendVerificationEmail(input: VerificationEmailInput): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  if (!apiKey || !from) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Production email provider is not configured');
    }
    console.info(`[development email] ${input.to}: verification code ${input.code}`);
    return;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.purpose === 'password_reset' ? '求学指南酱密码重置验证码' : '求学指南酱注册验证码',
      text: `你的${input.purpose === 'password_reset' ? '密码重置' : '注册'}验证码是 ${input.code}，${input.expiresInMinutes} 分钟内有效。请勿转发给他人。`,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Email provider rejected the request: ${response.status} ${detail}`);
  }
}
