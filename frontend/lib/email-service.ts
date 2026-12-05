import { delay, newId } from './data/query';
export interface SendEmailData {
    to: string;
    subject: string;
    body: string;
    attachments?: Array<{
        filename: string;
        content: string;
        encoding?: string;
    }>;
}

export interface EmailResponse {
    success: boolean;
    message: string;
    emailId?: string;
}

class EmailService {
    /** Emails are not sent from this build; the message is accepted so the flow can be shown. */
    async sendEmail(data: SendEmailData): Promise<EmailResponse> {
        await delay(300);
        if (!data.to?.includes('@')) return { success: false, message: 'Enter a valid email address' };
        return { success: true, message: `Email queued for ${data.to}`, emailId: newId('email') };
    }

    async getEmailTemplates(): Promise<any[]> {
        await delay();
        return [
            { id: 'order-confirmation', name: 'Order confirmation', subject: 'Your order is confirmed' },
            { id: 'thank-you', name: 'Thank you', subject: 'Thank you for shopping with us' },
            { id: 'offer', name: 'Weekend offer', subject: 'This weekend only: kitchen combo' },
        ];
    }
}

export const emailService = new EmailService();
