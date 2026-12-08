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

        $ip = isset($_SERVER['REMOTE_ADDR']) && is_string($_SERVER['REMOTE_ADDR'])
            ? substr($_SERVER['REMOTE_ADDR'], 0, 45)
            : null;

        $result = $this->model->createResetToken($identifier, $ip, 30);

        if (!empty($result['mail']['email']) && !empty($result['mail']['token'])) {
            $email       = (string)$result['mail']['email'];
            $displayName = htmlspecialchars((string)($result['mail']['display_name'] ?? ''), ENT_QUOTES, 'UTF-8');
            $token       = (string)$result['mail']['token'];

            $appUrl   = rtrim((string)($_ENV['APP_URL'] ?? getenv('APP_URL') ?: 'http://localhost'), '/');
            $resetUrl = $appUrl . '/reset-password?token=' . urlencode($token);

            $html = "<p>สวัสดีคุณ {$displayName}</p>"
                  . "<p>คุณได้ขอรีเซ็ตรหัสผ่านสำหรับระบบจัดการข้อสอบ</p>"
                  . "<p>คลิกลิงก์ด้านล่างเพื่อตั้งรหัสผ่านใหม่ (ลิงก์หมดอายุใน 30 นาที):</p>"
                  . "<p><a href=\"{$resetUrl}\">{$resetUrl}</a></p>";

            Mailer::send($email, 'รีเซ็ตรหัสผ่าน - ระบบจัดการข้อสอบ', $html);
        }

        $this->json(200, $result['data'], null);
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

    private function readInput(): array
    {
        $raw = file_get_contents('php://input');
        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }
        return $_POST;
    }

    private function verifyCsrfIfWeb(): void
    {
        if (Security::wantsJson()) {
            return;
        }
        $token = $_POST['csrf_token'] ?? $_POST['_csrf'] ?? null;
        if (!Security::verifyCsrf(is_string($token) ? $token : null)) {
            http_response_code(419);
            echo '419 Page Expired - Invalid CSRF token';
            exit;
        }
    }

    private function json(int $statusCode, mixed $data, ?array $error): void
    {
        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'data'  => $data,
            'error' => $error,
        ], JSON_UNESCAPED_UNICODE);
    }
}
