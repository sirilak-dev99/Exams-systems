<?php

declare(strict_types=1);

final class Mailer
{
    public static function send(string $to, string $subject, string $htmlBody): bool
    {
        $host       = trim((string)($_ENV['MAIL_HOST'] ?? getenv('MAIL_HOST') ?: ''));
        $port       = (int)($_ENV['MAIL_PORT'] ?? getenv('MAIL_PORT') ?: 587);
        $username   = (string)($_ENV['MAIL_USERNAME'] ?? getenv('MAIL_USERNAME') ?: '');
        $password   = (string)($_ENV['MAIL_PASSWORD'] ?? getenv('MAIL_PASSWORD') ?: '');
        $encryption = strtolower(trim((string)($_ENV['MAIL_ENCRYPTION'] ?? getenv('MAIL_ENCRYPTION') ?: 'tls')));
        $fromEmail  = trim((string)($_ENV['MAIL_FROM_ADDRESS'] ?? getenv('MAIL_FROM_ADDRESS') ?: 'no-reply@localhost'));
        $fromName   = trim((string)($_ENV['MAIL_FROM_NAME'] ?? getenv('MAIL_FROM_NAME') ?: 'Exam System'));

        if ($host === '' || $to === '') {
            Logger::error(new RuntimeException('Mailer: MAIL_HOST or recipient is empty'));
            return false;
        }

        $remote = ($encryption === 'ssl' ? 'ssl://' : 'tcp://') . $host . ':' . $port;
        $socket = @stream_socket_client($remote, $errno, $errstr, 15);
        if (!$socket) {
            Logger::error(new RuntimeException("Mailer connection failed: {$errstr} ({$errno})"));
            return false;
        }

        stream_set_timeout($socket, 15);

        try {
            self::expect($socket, 220);
            self::cmd($socket, "EHLO localhost", 250);

            if ($encryption === 'tls') {
                self::cmd($socket, "STARTTLS", 220);
                if (!stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                    throw new RuntimeException('Failed to enable TLS encryption');
                }
                self::cmd($socket, "EHLO localhost", 250);
            }

            if ($username !== '') {
                self::cmd($socket, "AUTH LOGIN", 334);
                self::cmd($socket, base64_encode($username), 334);
                self::cmd($socket, base64_encode($password), 235);
            }

            self::cmd($socket, "MAIL FROM:<{$fromEmail}>", 250);
            self::cmd($socket, "RCPT TO:<{$to}>", 250);
            self::cmd($socket, "DATA", 354);

            $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
            $headers = [
                "From: {$fromName} <{$fromEmail}>",
                "To: <{$to}>",
                "Subject: {$encodedSubject}",
                "MIME-Version: 1.0",
                "Content-Type: text/html; charset=UTF-8",
                "Content-Transfer-Encoding: base64",
            ];

            $payload = implode("\r\n", $headers) . "\r\n\r\n" . chunk_split(base64_encode($htmlBody)) . "\r\n.";
            self::cmd($socket, $payload, 250);
            self::cmd($socket, "QUIT", 221);

            fclose($socket);
            return true;
        } catch (Throwable $e) {
            Logger::error($e);
            fclose($socket);
            return false;
        }
    }

    private static function cmd($socket, string $command, int $expectedCode): void
    {
        fwrite($socket, $command . "\r\n");
        self::expect($socket, $expectedCode);
    }

    private static function expect($socket, int $expectedCode): void
    {
        $response = '';
        while (($line = fgets($socket, 515)) !== false) {
            $response .= $line;
            if (isset($line[3]) && $line[3] === ' ') {
                break;
            }
        }
        $code = (int)substr($response, 0, 3);
        if ($code !== $expectedCode) {
            throw new RuntimeException("SMTP expected {$expectedCode}, got {$code}: " . trim($response));
        }
    }
}
