package com.mekong.identity.service;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.io.UnsupportedEncodingException;
import java.nio.charset.StandardCharsets;

/**
 * Dịch vụ gửi email xác thực OTP (đăng ký tài khoản & khôi phục mật khẩu) qua SMTP.
 */
@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final JavaMailSender mailSender;

    @Value("${identity.mail.enabled:false}")
    private boolean mailEnabled;

    @Value("${identity.mail.from:no-reply@mekongauto.vn}")
    private String fromAddress;

    @Value("${identity.mail.from-name:Mekong Auto 3S}")
    private String fromName;

    @Value("${spring.mail.username:}")
    private String smtpUsername;

    public EmailService(ObjectProvider<JavaMailSender> mailSenderProvider) {
        this.mailSender = mailSenderProvider.getIfAvailable();
    }

    public void sendRegistrationOtp(String toEmail, String fullName, String otp) {
        String subject = "[Mekong Auto 3S] Mã OTP xác minh đăng ký tài khoản";
        String html = buildOtpEmailHtml(
                fullName,
                "Xác minh đăng ký tài khoản",
                "Cảm ơn bạn đã đăng ký tài khoản tại <strong>Mekong Auto 3S</strong>. Vui lòng nhập mã OTP dưới đây để hoàn tất kích hoạt tài khoản:",
                otp
        );
        sendHtmlEmail(toEmail, subject, html);
    }

    public void sendPasswordResetOtp(String toEmail, String fullName, String otp) {
        String subject = "[Mekong Auto 3S] Mã OTP khôi phục mật khẩu";
        String html = buildOtpEmailHtml(
                fullName,
                "Khôi phục mật khẩu",
                "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>Mekong Auto 3S</strong> của bạn. Vui lòng sử dụng mã OTP dưới đây để tiếp tục:",
                otp
        );
        sendHtmlEmail(toEmail, subject, html);
    }

    private void sendHtmlEmail(String toEmail, String subject, String htmlContent) {
        if (!mailEnabled) {
            log.info("IDENTITY_MAIL_ENABLED=false — bỏ qua gửi email tới {} (fallback an toàn).", toEmail);
            return;
        }
        if (smtpUsername == null || smtpUsername.isBlank() || mailSender == null) {
            log.warn("Email OTP không thể gửi tới {} vì IDENTITY_MAIL_ENABLED=true nhưng chưa cấu hình SMTP_USERNAME / SMTP_PASSWORD.", toEmail);
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Dịch vụ gửi email chưa được cấu hình SMTP. Vui lòng cấu hình SMTP_USERNAME và SMTP_PASSWORD."
            );
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(
                    message,
                    MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED,
                    StandardCharsets.UTF_8.name()
            );
            String senderEmail = (fromAddress != null && !fromAddress.isBlank()) ? fromAddress : smtpUsername;
            helper.setFrom(senderEmail, fromName);
            helper.setTo(toEmail);
            helper.setSubject(subject);
            helper.setText(htmlContent, true);
            mailSender.send(message);
            log.info("Đã gửi email OTP thành công tới {}", toEmail);
        } catch (MailException | MessagingException | UnsupportedEncodingException ex) {
            log.error("Lỗi khi gửi email OTP tới {}: {}", toEmail, ex.getMessage(), ex);
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Không thể gửi email OTP lúc này. Vui lòng kiểm tra cấu hình SMTP hoặc thử lại sau."
            );
        }
    }

    private String buildOtpEmailHtml(String fullName, String title, String introHtml, String otp) {
        String safeName = (fullName == null || fullName.isBlank()) ? "Quý khách" : escapeHtml(fullName);
        return """
                <!DOCTYPE html>
                <html lang="vi">
                <body style="margin:0;padding:0;background-color:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#111827;">
                  <table width="100%%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
                    <tr>
                      <td align="center">
                        <table width="100%%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
                          <tr>
                            <td style="background:#0f172a;padding:24px 32px;color:#ffffff;">
                              <div style="font-size:18px;font-weight:700;letter-spacing:0.5px;">MEKONG AUTO 3S</div>
                              <div style="font-size:12px;color:#94a3b8;margin-top:4px;">Hệ thống Đại lý Ô tô 3S · Đồng Nai</div>
                            </td>
                          </tr>
                          <tr>
                            <td style="padding:32px;">
                              <h2 style="margin:0 0 12px;font-size:20px;color:#0f172a;">%s</h2>
                              <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#374151;">Xin chào <strong>%s</strong>,</p>
                              <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#374151;">%s</p>
                              <div style="background:#f8fafc;border:1px dashed #cbd5e1;border-radius:12px;padding:20px;text-align:center;margin-bottom:24px;">
                                <div style="font-size:11px;font-weight:700;letter-spacing:1.5px;color:#64748b;text-transform:uppercase;margin-bottom:8px;">Mã xác thực OTP</div>
                                <div style="font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#0f172a;">%s</div>
                              </div>
                              <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#6b7280;">Mã OTP có hiệu lực trong vòng <strong>5 phút</strong>.</p>
                              <p style="margin:0;font-size:13px;line-height:1.5;color:#6b7280;">Vì lý do bảo mật, vui lòng không chia sẻ mã này cho bất kỳ ai.</p>
                            </td>
                          </tr>
                          <tr>
                            <td style="background:#f8fafc;padding:16px 32px;border-top:1px solid #e5e7eb;font-size:12px;color:#94a3b8;text-align:center;">
                              © 2026 Mekong Auto 3S · Email tự động, vui lòng không trả lời.
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </body>
                </html>
                """.formatted(title, safeName, introHtml, escapeHtml(otp));
    }

    private String escapeHtml(String input) {
        return input
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }
}
