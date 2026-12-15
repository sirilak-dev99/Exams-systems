<?php

declare(strict_types=1);

final class PasswordResetController extends Controller
{
    private PasswordResetModel $model;

    public function __construct()
    {
        $this->model = new PasswordResetModel();
    }

    // POST /forgot-password
    public function forgotPassword(): void
    {
        $this->verifyCsrfIfWeb();

        $input      = $this->readInput();
        $identifier = strtolower(trim((string)($input['identifier'] ?? ($input['email'] ?? ''))));

        if ($identifier === '') {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุอีเมลหรือรหัสนิสิต (identifier)',
            ]);
            return;
        }

        $ip     = $this->clientIp();
        $bucket = 'forgot_password:' . $ip . ':' . $identifier;

        if (!Security::checkRateLimit($bucket, 5, 900)) {
            $this->json(429, null, [
                'code'    => 'TOO_MANY_ATTEMPTS',
                'message' => 'คำขอรีเซ็ตรหัสผ่านถี่เกินกำหนด กรุณารอ 15 นาทีแล้วลองใหม่อีกครั้ง',
            ]);
            return;
        }

        $ttlMinutes = SystemSettingModel::getInt('password_reset_ttl_min', 30);
        $result     = $this->model->createResetToken($identifier, $ip, $ttlMinutes);

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        if (!empty($result['mail']['email']) && !empty($result['mail']['token'])) {
            $email       = (string)$result['mail']['email'];
            $displayName = htmlspecialchars((string)($result['mail']['display_name'] ?? ''), ENT_QUOTES, 'UTF-8');
            $token       = (string)$result['mail']['token'];

            $appUrl   = rtrim((string)($_ENV['APP_URL'] ?? getenv('APP_URL') ?: 'http://localhost'), '/');
            $resetUrl = $appUrl . '/login?reset=' . urlencode($token);

            $html = "<p>สวัสดีคุณ {$displayName}</p>"
                . "<p>คุณได้ขอรีเซ็ตรหัสผ่านสำหรับระบบจัดการข้อสอบ</p>"
                . "<p>คลิกลิงก์ด้านล่างเพื่อตั้งรหัสผ่านใหม่ (ลิงก์หมดอายุใน 30 นาที):</p>"
                . "<p><a href=\"{$resetUrl}\">{$resetUrl}</a></p>";

            Mailer::send($email, 'รีเซ็ตรหัสผ่าน - ระบบจัดการข้อสอบ', $html);
        }

        $this->json(200, $result['data'], null);
    }

    // GET /reset-password?token=...
    public function redirectResetPage(): void
    {
        $token = trim((string)($_GET['token'] ?? ''));
        $target = $token !== '' ? '/login?reset=' . urlencode($token) : '/login';
        $this->redirect($target);
    }

    // POST /reset-password
    public function resetPassword(): void
    {
        $this->verifyCsrfIfWeb();

        $input       = $this->readInput();
        $token       = trim((string)($input['token'] ?? ''));
        $newPassword = (string)($input['new_password'] ?? ($input['password'] ?? ''));

        if ($token === '') {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุโทเค็นรีเซ็ตรหัสผ่าน (token)',
            ]);
            return;
        }

        if (strlen($newPassword) < 6) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร',
            ]);
            return;
        }

        $result = $this->model->resetPasswordWithToken($token, $newPassword);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }
}
