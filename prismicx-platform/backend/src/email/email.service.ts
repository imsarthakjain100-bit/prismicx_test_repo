/**
 * Email Service
 * 
 * Provides email sending capabilities using Nodemailer.
 * Supports SMTP (SendGrid, SES, Gmail, custom SMTP).
 * Falls back to logging if no SMTP credentials are configured.
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

export interface EmailOptions {
    to: string | string[];
    subject: string;
    body: string;
    from?: string;
    isHtml?: boolean;
    replyTo?: string;
    cc?: string | string[];
    bcc?: string | string[];
    attachments?: Array<{
        filename: string;
        content: string | Buffer;
        contentType?: string;
    }>;
}

export interface EmailResult {
    sent: boolean;
    mock: boolean;
    messageId?: string;
    recipients: string[];
    subject: string;
    bodyPreview: string;
    sentAt: string;
    provider?: string;
}

@Injectable()
export class EmailService implements OnModuleInit {
    private readonly logger = new Logger(EmailService.name);
    private transporter: nodemailer.Transporter | null = null;
    private isConfigured = false;
    private providerName = 'none';

    onModuleInit() {
        this.initializeTransporter();
    }

    private initializeTransporter(): void {
        const smtpHost = process.env.SMTP_HOST;
        const smtpPort = parseInt(process.env.SMTP_PORT || '587', 10);
        const smtpUser = process.env.SMTP_USER;
        const smtpPass = process.env.SMTP_PASS;

        // Auto-detect provider
        if (smtpHost?.includes('sendgrid')) {
            this.providerName = 'SendGrid';
        } else if (smtpHost?.includes('amazonaws') || smtpHost?.includes('ses')) {
            this.providerName = 'AWS SES';
        } else if (smtpHost?.includes('gmail')) {
            this.providerName = 'Gmail';
        } else if (smtpHost) {
            this.providerName = 'SMTP';
        }

        if (smtpHost && smtpUser && smtpPass) {
            try {
                this.transporter = nodemailer.createTransport({
                    host: smtpHost,
                    port: smtpPort,
                    secure: smtpPort === 465,
                    auth: {
                        user: smtpUser,
                        pass: smtpPass,
                    },
                    connectionTimeout: 10000,
                    socketTimeout: 15000,
                });
                this.isConfigured = true;
                this.logger.log(`Email service initialized with ${this.providerName} (${smtpHost}:${smtpPort})`);
            } catch (error) {
                this.logger.error(`Failed to initialize email transporter: ${(error as Error).message}`);
            }
        } else {
            this.logger.warn(
                'Email service not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS in .env. ' +
                'Emails will be logged but not sent.',
            );
        }
    }

    /**
     * Check if the email service is properly configured
     */
    isAvailable(): boolean {
        return this.isConfigured && this.transporter !== null;
    }

    /**
     * Send an email
     */
    async send(options: EmailOptions): Promise<EmailResult> {
        const recipients = Array.isArray(options.to) ? options.to : [options.to];
        const fromAddress = options.from || process.env.SMTP_FROM || process.env.SMTP_USER || 'noreply@prismicx.com';
        const now = new Date().toISOString();

        if (!this.isAvailable()) {
            // Log-only fallback
            this.logger.log(`[MOCK EMAIL] To: ${recipients.join(', ')}`);
            this.logger.log(`[MOCK EMAIL] Subject: ${options.subject}`);
            this.logger.log(`[MOCK EMAIL] Body: ${options.body.substring(0, 200)}...`);

            return {
                sent: false,
                mock: true,
                recipients,
                subject: options.subject,
                bodyPreview: options.body.substring(0, 200),
                sentAt: now,
                provider: 'mock (configure SMTP_HOST, SMTP_USER, SMTP_PASS to send real emails)',
            };
        }

        try {
            const mailOptions: nodemailer.SendMailOptions = {
                from: fromAddress,
                to: recipients.join(', '),
                subject: options.subject,
                replyTo: options.replyTo,
                cc: options.cc,
                bcc: options.bcc,
            };

            if (options.isHtml !== false) {
                mailOptions.html = options.body;
            } else {
                mailOptions.text = options.body;
            }

            if (options.attachments) {
                mailOptions.attachments = options.attachments;
            }

            const info = await this.transporter!.sendMail(mailOptions);

            this.logger.log(`Email sent via ${this.providerName}: ${info.messageId} → ${recipients.join(', ')}`);

            return {
                sent: true,
                mock: false,
                messageId: info.messageId,
                recipients,
                subject: options.subject,
                bodyPreview: options.body.substring(0, 200),
                sentAt: now,
                provider: this.providerName,
            };
        } catch (error) {
            const err = error as Error;
            this.logger.error(`Email send failed: ${err.message}`, err.stack);
            throw new Error(`Email send failed: ${err.message}`);
        }
    }

    /**
     * Verify SMTP connection (health check)
     */
    async verify(): Promise<boolean> {
        if (!this.transporter) return false;
        try {
            await this.transporter.verify();
            return true;
        } catch {
            return false;
        }
    }
}
