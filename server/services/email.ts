interface VerificationEmailInput {
  to: string;
  code: string;
  expiresInMinutes: number;
  purpose?: 'register' | 'password_reset';
}

interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

async function sendEmail(message: EmailMessage): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  if (!apiKey || !from) {
    if (process.env.NODE_ENV === 'production') throw new Error('Production email provider is not configured');
    console.info(`[development email] to=${message.to} subject=${message.subject}\n${message.text}`);
    return;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [message.to], subject: message.subject, text: message.text }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Email provider rejected the request: ${response.status} ${detail}`);
  }
}

export async function sendVerificationEmail(input: VerificationEmailInput): Promise<void> {
  const resetting = input.purpose === 'password_reset';
  await sendEmail({
    to: input.to,
    subject: resetting ? '求学指南密码重置验证码' : '求学指南注册验证码',
    text: `你的${resetting ? '密码重置' : '注册'}验证码是 ${input.code}，${input.expiresInMinutes} 分钟内有效。请勿转发给他人。`,
  });
}

export async function sendSubmissionReviewEmail(input: {
  to: string;
  submitterRealName: string;
  submitterNickname: string;
  enrollmentYear: number | null;
  category: string;
  fileName: string;
  fileSize: number;
}): Promise<void> {
  const reviewUrl = `${(process.env.APP_BASE_URL || 'http://localhost:5173').replace(/\/$/, '')}/admin?tab=submissions`;
  await sendEmail({
    to: input.to,
    subject: `新投稿待审核：${input.fileName}`,
    text: [
      '有一份新的文件投稿等待审核。',
      `投稿人：${input.submitterRealName}（${input.submitterNickname}）`,
      `入学年份：${input.enrollmentYear ? `${input.enrollmentYear}级` : '未填写'}`,
      `分类：${input.category}`,
      `文件：${input.fileName}`,
      `大小：${(input.fileSize / 1024 / 1024).toFixed(2)} MB`,
      `审核入口：${reviewUrl}`,
    ].join('\n'),
  });
}
