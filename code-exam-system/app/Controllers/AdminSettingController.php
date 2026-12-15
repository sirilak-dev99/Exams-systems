<?php

declare(strict_types=1);

final class AdminSettingController extends Controller
{
    private SystemSettingModel $model;
    private AuditLogModel $auditModel;

    public function __construct()
    {
        $this->model      = new SystemSettingModel();
        $this->auditModel = new AuditLogModel();
    }

    // GET /api/admin/settings
    public function index(): void
    {
        Security::requirePermission('system.settings');

        $data = $this->model->listAllSettings();
        $this->json(200, $data, null);
    }

    // POST /api/admin/settings
    public function update(): void
    {
        Security::requirePermission('system.settings');
        $this->verifyCsrfIfWeb();

        $actorId = $this->authUserId();
        if ($actorId === null) {
            $this->json(401, null, [
                'code'    => 'UNAUTHORIZED',
                'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน',
            ]);
            return;
        }

        $input = $this->readInput();

        if (!isset($input['settings']) || !is_array($input['settings'])) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุข้อมูลในฟิลด์ settings เป็นอ็อบเจกต์ {key: value}',
                'errors'  => ['settings' => 'ฟิลด์ settings ต้องเป็นอ็อบเจกต์ของค่าที่ต้องการแก้ไข'],
            ]);
            return;
        }

        $reason = trim((string)($input['reason'] ?? ''));
        if (mb_strlen($reason) > 500) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'เหตุผลการแก้ไขต้องไม่เกิน 500 ตัวอักษร',
                'errors'  => ['reason' => 'ความยาวเหตุผลต้องไม่เกิน 500 ตัวอักษร'],
            ]);
            return;
        }

        $result = $this->model->updateSettings($input['settings'], $actorId);

        if (isset($result['error'])) {
            [$status, $code, $message, $fieldErrors] = $result['error'];
            $errPayload = [
                'code'    => $code,
                'message' => $message,
            ];
            if ($fieldErrors !== []) {
                $errPayload['errors'] = $fieldErrors;
            }
            $this->json($status, null, $errPayload);
            return;
        }

        $oldValues = $result['old_values'] ?? [];
        $newValues = $result['new_values'] ?? [];

        if ($newValues !== []) {
            $this->auditModel->record(
                $actorId,
                'UPDATE_SYSTEM_SETTINGS',
                'system_settings',
                null,
                $oldValues,
                $newValues,
                $reason !== '' ? $reason : 'ปรับปรุงการตั้งค่าระบบ',
                $this->clientIp(),
                $this->clientUserAgent()
            );
        }

        $this->json(200, $result['data'], null);
    }
}