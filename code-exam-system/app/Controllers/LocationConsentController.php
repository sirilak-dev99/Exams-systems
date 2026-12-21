<?php

declare(strict_types=1);

final class LocationConsentController extends Controller
{
    private LocationConsentModel $model;

    public function __construct()
    {
        $this->model = new LocationConsentModel();
    }

    // POST /exams/{id}/location-consents
    public function store(int|string $id): void
    {
        $userId = $this->requireLoggedInUserId();
        if ($userId === null) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input = $this->readInput();

        if (!isset($input['consent_given']) || filter_var($input['consent_given'], FILTER_VALIDATE_BOOLEAN) !== true) {
            $this->json(422, null, [
                'code'    => 'CONSENT_REQUIRED',
                'message' => 'กรุณายืนยันการให้ความยินยอมเข้าถึงตำแหน่ง (consent_given = true)',
            ]);
            return;
        }

        $attemptId = null;
        if (array_key_exists('attempt_id', $input) && $input['attempt_id'] !== null && $input['attempt_id'] !== '') {
            $attemptId = $this->parsePositiveId($input['attempt_id']);
            if ($attemptId === null) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'attempt_id ต้องเป็นจำนวนเต็มบวก']);
                return;
            }
        }

        $consentVersion = trim((string)($input['consent_version'] ?? 'v1'));
        if ($consentVersion === '') {
            $consentVersion = 'v1';
        } elseif (mb_strlen($consentVersion) > 20) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'consent_version ต้องมีความยาวไม่เกิน 20 ตัวอักษร']);
            return;
        }

        $result = $this->model->giveConsent(
            $examId,
            $userId,
            $attemptId,
            $consentVersion,
            $this->clientIp(),
            $this->clientUserAgent()
        );

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(201, $result['data'], null);
    }

    // POST /location-consents/{id}/revoke
    public function revoke(int|string $id): void
    {
        $userId = $this->requireLoggedInUserId();
        if ($userId === null) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $consentId = $this->parsePositiveId($id);
        if ($consentId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสความยินยอมต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $result = $this->model->revokeConsent($consentId, $userId);

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /attempts/{id}/locations
    public function storeLocation(int|string $id): void
    {
        $userId = $this->requireLoggedInUserId();
        if ($userId === null) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $attemptId = $this->parsePositiveId($id);
        if ($attemptId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรอบการสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        $bucket = "attempt_location:u{$userId}:a{$attemptId}";
        if (!Security::checkRateLimit($bucket, 20, 60)) {
            $this->json(429, null, [
                'code'    => 'TOO_MANY_REQUESTS',
                'message' => 'ส่งข้อมูลตำแหน่งถี่เกินกำหนด กรุณารอสักครู่แล้วลองใหม่อีกครั้ง',
            ]);
            return;
        }

        $input = $this->readInput();

        $consentId = $this->parsePositiveId($input['consent_id'] ?? '');
        if ($consentId === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ consent_id ที่ถูกต้อง']);
            return;
        }

        if (!isset($input['latitude']) || !is_numeric($input['latitude']) || !isset($input['longitude']) || !is_numeric($input['longitude'])) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุค่า latitude และ longitude เป็นตัวเลข']);
            return;
        }

        $latitude  = (float)$input['latitude'];
        $longitude = (float)$input['longitude'];

        if (!is_finite($latitude) || !is_finite($longitude) || $latitude < -90.0 || $latitude > 90.0 || $longitude < -180.0 || $longitude > 180.0) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'ค่าพิกัดต้องอยู่ในช่วง latitude (-90 ถึง 90) และ longitude (-180 ถึง 180)']);
            return;
        }

        $accuracyMeters = null;
        if (array_key_exists('accuracy_meters', $input) && $input['accuracy_meters'] !== null && $input['accuracy_meters'] !== '') {
            if (
                !is_numeric($input['accuracy_meters'])
                || !is_finite((float)$input['accuracy_meters'])
                || (float)$input['accuracy_meters'] < 0
                || (float)$input['accuracy_meters'] > 100000
            ) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'accuracy_meters ต้องอยู่ระหว่าง 0 ถึง 100000 เมตร']);
                return;
            }
            $accuracyMeters = (float)$input['accuracy_meters'];
        }

        $result = $this->model->logLocation(
            $attemptId,
            $userId,
            $consentId,
            $latitude,
            $longitude,
            $accuracyMeters,
            $this->clientIp()
        );

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(201, $result['data'], null);
    }

    private function requireLoggedInUserId(): ?int
    {
        Security::startSession();

        $uid = $_SESSION['user']['id_users']
            ?? $_SESSION['user_id']
            ?? $_SESSION['id_users']
            ?? null;

        if ($uid === null || (int)$uid <= 0) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return null;
        }

        if (!Security::hasPermission('attempt.take')) {
            $this->json(403, null, ['code' => 'FORBIDDEN', 'message' => 'การเข้าสอบสำหรับนิสิตเท่านั้น']);
            return null;
        }

        return (int)$uid;
    }
}