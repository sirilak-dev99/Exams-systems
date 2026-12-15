<?php

declare(strict_types=1);

final class SystemSettingModel
{
    private PDO $db;

    /** @var array<string, string>|null */
    private static ?array $cachedRawMap = null;

    /**
     * นิยามโครงสร้างค่าตั้งค่าระบบทั้งหมด (type, default, min, max, group, description)
     */
    public const DEFINITIONS = [
        'login_rate_window_min' => [
            'type'        => 'int',
            'default'     => 15,
            'min'         => 1,
            'max'         => 1440,
            'group'       => 'security',
            'group_label' => 'ความปลอดภัยและการเข้าสู่ระบบ',
            'label'       => 'ช่วงเวลานับการล็อกอินผิดพลาด (นาที)',
            'description' => 'ช่วงเวลา (นาที) ที่ใช้นับจำนวนครั้งการล็อกอินผิดพลาด',
        ],
        'login_rate_threshold' => [
            'type'        => 'int',
            'default'     => 5,
            'min'         => 1,
            'max'         => 50,
            'group'       => 'security',
            'group_label' => 'ความปลอดภัยและการเข้าสู่ระบบ',
            'label'       => 'จำนวนครั้งล็อกอินผิดสูงสุดก่อนล็อก',
            'description' => 'จำนวนครั้งที่ล็อกอินผิดพลาดก่อนระงับการเข้าสู่ระบบชั่วคราว',
        ],
        'idle_timeout_min' => [
            'type'        => 'int',
            'default'     => 30,
            'min'         => 5,
            'max'         => 1440,
            'group'       => 'security',
            'group_label' => 'ความปลอดภัยและการเข้าสู่ระบบ',
            'label'       => 'เวลาออกจากระบบอัตโนมัติเมื่อไม่ใช้งาน (นาที)',
            'description' => 'ระยะเวลา (นาที) ที่ระบบจะออกจากระบบอัตโนมัติเมื่อไม่มีการใช้งาน',
        ],
        'password_reset_ttl_min' => [
            'type'        => 'int',
            'default'     => 30,
            'min'         => 5,
            'max'         => 1440,
            'group'       => 'security',
            'group_label' => 'ความปลอดภัยและการเข้าสู่ระบบ',
            'label'       => 'อายุลิงก์รีเซ็ตรหัสผ่าน (นาที)',
            'description' => 'อายุการใช้งานลิงก์รีเซ็ตรหัสผ่าน (นาที)',
        ],
        'default_pass_percent' => [
            'type'        => 'float',
            'default'     => 50.0,
            'min'         => 0,
            'max'         => 100,
            'group'       => 'exam_defaults',
            'group_label' => 'ค่าเริ่มต้นชุดข้อสอบ',
            'label'       => 'เกณฑ์คะแนนผ่านเริ่มต้น (%)',
            'description' => 'เกณฑ์คะแนนผ่านเริ่มต้นของชุดข้อสอบ (%)',
        ],
        'default_max_attempts' => [
            'type'        => 'int',
            'default'     => 1,
            'min'         => 1,
            'max'         => 20,
            'group'       => 'exam_defaults',
            'group_label' => 'ค่าเริ่มต้นชุดข้อสอบ',
            'label'       => 'จำนวนครั้งที่เข้าสอบได้เริ่มต้น',
            'description' => 'จำนวนครั้งที่อนุญาตให้เข้าสอบได้เริ่มต้น',
        ],
        'default_grace_period_min' => [
            'type'        => 'int',
            'default'     => 5,
            'min'         => 0,
            'max'         => 60,
            'group'       => 'exam_defaults',
            'group_label' => 'ค่าเริ่มต้นชุดข้อสอบ',
            'label'       => 'เวลาผ่อนผันหลังหมดเวลาสอบเริ่มต้น (นาที)',
            'description' => 'ระยะเวลาผ่อนผันหลังหมดเวลาสอบเริ่มต้น (นาที)',
        ],
        'max_import_file_mb' => [
            'type'        => 'int',
            'default'     => 10,
            'min'         => 1,
            'max'         => 100,
            'group'       => 'import',
            'group_label' => 'การนำเข้าข้อมูล',
            'label'       => 'ขนาดไฟล์นำเข้าสูงสุด (MB)',
            'description' => 'ขนาดไฟล์นำเข้าข้อมูล/ข้อสอบสูงสุด (MB)',
        ],
    ];

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public static function clearCache(): void
    {
        self::$cachedRawMap = null;
    }

    /**
     * อ่านค่า int จาก system_settings (มี fallback และตรวจช่วง min/max เสมอ)
     */
    public static function getInt(string $key, int $fallback): int
    {
        $rawMap = self::loadRawMapSafely();
        $def    = self::DEFINITIONS[$key] ?? null;

        if (!array_key_exists($key, $rawMap)) {
            return $fallback;
        }

        $raw = trim((string)$rawMap[$key]);
        if ($raw === '' || !is_numeric($raw)) {
            return $fallback;
        }

        $val = (int)$raw;
        if (is_array($def)) {
            if (isset($def['min']) && $val < (int)$def['min']) {
                return $fallback;
            }
            if (isset($def['max']) && $val > (int)$def['max']) {
                return $fallback;
            }
        }

        return $val;
    }

    /**
     * อ่านค่า float จาก system_settings (มี fallback และตรวจช่วง min/max เสมอ)
     */
    public static function getFloat(string $key, float $fallback): float
    {
        $rawMap = self::loadRawMapSafely();
        $def    = self::DEFINITIONS[$key] ?? null;

        if (!array_key_exists($key, $rawMap)) {
            return $fallback;
        }

        $raw = trim((string)$rawMap[$key]);
        if ($raw === '' || !is_numeric($raw)) {
            return $fallback;
        }

        $val = (float)$raw;
        if (is_array($def)) {
            if (isset($def['min']) && $val < (float)$def['min']) {
                return $fallback;
            }
            if (isset($def['max']) && $val > (float)$def['max']) {
                return $fallback;
            }
        }

        return $val;
    }

    /**
     * @return array<string, string>
     */
    private static function loadRawMapSafely(): array
    {
        if (self::$cachedRawMap !== null) {
            return self::$cachedRawMap;
        }

        try {
            $pdo  = Database::getConnection();
            $stmt = $pdo->query("SELECT setting_key, setting_value FROM system_settings");
            $map  = [];
            if ($stmt !== false) {
                foreach ($stmt->fetchAll() as $row) {
                    $k = (string)($row['setting_key'] ?? '');
                    if ($k !== '') {
                        $map[$k] = (string)($row['setting_value'] ?? '');
                    }
                }
            }
            self::$cachedRawMap = $map;
            return $map;
        } catch (Throwable $e) {
            return [];
        }
    }

    /**
     * ดึงรายการค่าตั้งค่าทั้งหมดพร้อมชนิดจริง, min, max, group, description, ผู้แก้ล่าสุด, เวลาแก้
     *
     * @return array{settings: array<int, array<string, mixed>>, settings_map: array<string, mixed>}
     */
    public function listAllSettings(): array
    {
        $stmt = $this->db->query("
            SELECT
                ss.setting_key,
                ss.setting_value,
                ss.description,
                ss.updated_by,
                ss.updated_at,
                u.display_name AS updated_by_name,
                u.email AS updated_by_email
            FROM system_settings ss
            LEFT JOIN users u ON u.id_users = ss.updated_by
        ");

        $dbRows = [];
        if ($stmt !== false) {
            foreach ($stmt->fetchAll() as $row) {
                $dbRows[(string)$row['setting_key']] = $row;
            }
        }

        $items = [];
        $map   = [];

        foreach (self::DEFINITIONS as $key => $def) {
            $dbRow = $dbRows[$key] ?? null;
            $typedValue = $dbRow !== null
                ? $this->castToTypedValue((string)$dbRow['setting_value'], $def['type'], $def['default'])
                : $def['default'];

            $desc = ($dbRow !== null && trim((string)($dbRow['description'] ?? '')) !== '')
                ? (string)$dbRow['description']
                : (string)$def['description'];

            $items[] = [
                'key'              => $key,
                'value'            => $typedValue,
                'default_value'    => $def['default'],
                'type'             => $def['type'],
                'min'              => $def['min'],
                'max'              => $def['max'],
                'group'            => $def['group'],
                'group_label'      => $def['group_label'],
                'label'            => $def['label'],
                'description'      => $desc,
                'updated_by'       => $dbRow !== null && $dbRow['updated_by'] !== null ? (int)$dbRow['updated_by'] : null,
                'updated_by_name'  => $dbRow['updated_by_name'] ?? null,
                'updated_by_email' => $dbRow['updated_by_email'] ?? null,
                'updated_at'       => $dbRow['updated_at'] ?? null,
            ];

            $map[$key] = $typedValue;
        }

        return [
            'settings'     => $items,
            'settings_map' => $map,
        ];
    }

    /**
     * ตรวจสอบความถูกต้องและบันทึกหลายค่าใน Transaction เดียว (ผิดค่าเดียวไม่บันทึกเลย)
     *
     * @param array<string, mixed> $incomingSettings
     * @return array<string, mixed>
     */
    public function updateSettings(array $incomingSettings, int $actorUserId): array
    {
        if ($incomingSettings === []) {
            return [
                'error' => [
                    422,
                    'VALIDATION_ERROR',
                    'กรุณาระบุรายการตั้งค่าที่ต้องการแก้ไขอย่างน้อย 1 รายการ',
                    [],
                ],
            ];
        }

        $errors          = [];
        $validatedValues = [];

        foreach ($incomingSettings as $rawKey => $rawVal) {
            $key = trim((string)$rawKey);
            if (!isset(self::DEFINITIONS[$key])) {
                $errors[$key] = "ไม่พบคีย์การตั้งค่า '{$key}' ในระบบ";
                continue;
            }

            $def = self::DEFINITIONS[$key];
            [$ok, $parsedVal, $errMsg] = $this->validateSingleValue($rawVal, $def);
            if (!$ok) {
                $errors[$key] = $errMsg;
                continue;
            }

            $validatedValues[$key] = $parsedVal;
        }

        if ($errors !== []) {
            $firstKey = (string)array_key_first($errors);
            return [
                'error' => [
                    422,
                    'VALIDATION_ERROR',
                    "ข้อมูลการตั้งค่าไม่ถูกต้อง ({$firstKey}: {$errors[$firstKey]})",
                    $errors,
                ],
            ];
        }

        $this->db->beginTransaction();
        try {
            $stmtSelect = $this->db->prepare("
                SELECT setting_value
                FROM system_settings
                WHERE setting_key = :key
                LIMIT 1
                FOR UPDATE
            ");

            $stmtUpsert = $this->db->prepare("
                INSERT INTO system_settings (
                    setting_key, setting_value, description, updated_by, updated_at
                ) VALUES (
                    :key, :val, :desc, :uid, NOW()
                )
                ON DUPLICATE KEY UPDATE
                    setting_value = VALUES(setting_value),
                    updated_by = VALUES(updated_by),
                    updated_at = NOW()
            ");

            $oldValues = [];
            $newValues = [];

            foreach ($validatedValues as $key => $typedVal) {
                $def = self::DEFINITIONS[$key];

                $stmtSelect->execute([':key' => $key]);
                $existingRaw = $stmtSelect->fetchColumn();
                $oldTyped    = $existingRaw !== false
                    ? $this->castToTypedValue((string)$existingRaw, $def['type'], $def['default'])
                    : $def['default'];

                $strVal = $this->serializeValue($typedVal, $def['type']);

                $stmtUpsert->execute([
                    ':key'  => $key,
                    ':val'  => $strVal,
                    ':desc' => $def['description'],
                    ':uid'  => $actorUserId,
                ]);

                if ($oldTyped !== $typedVal) {
                    $oldValues[$key] = $oldTyped;
                    $newValues[$key] = $typedVal;
                }
            }

            $this->db->commit();
            self::clearCache();

            return [
                'data'       => $this->listAllSettings(),
                'old_values' => $oldValues,
                'new_values' => $newValues,
            ];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * @param array<string, mixed> $def
     * @return array{0: bool, 1: int|float|bool|string, 2: string}
     */
    private function validateSingleValue(mixed $raw, array $def): array
    {
        $type = (string)$def['type'];
        $min  = $def['min'] ?? null;
        $max  = $def['max'] ?? null;

        if ($raw === null || is_array($raw) || is_object($raw) || is_bool($raw)) {
            return [false, 0, 'ชนิดข้อมูลไม่ถูกต้อง (ต้องเป็นตัวเลข)'];
        }

        if ($type === 'int') {
            if (is_int($raw)) {
                $val = $raw;
            } elseif (is_string($raw) && preg_match('/^-?\d+$/', trim($raw))) {
                $val = (int)trim($raw);
            } elseif (is_float($raw) && floor($raw) === $raw) {
                $val = (int)$raw;
            } else {
                return [false, 0, 'ต้องเป็นจำนวนเต็มเท่านั้น'];
            }

            if ($min !== null && $val < (int)$min) {
                return [false, 0, "ค่าต้องไม่น้อยกว่า {$min}"];
            }
            if ($max !== null && $val > (int)$max) {
                return [false, 0, "ค่าต้องไม่เกิน {$max}"];
            }

            return [true, $val, ''];
        }

        if ($type === 'float') {
            if (!is_int($raw) && !is_float($raw) && !(is_string($raw) && is_numeric(trim($raw)))) {
                return [false, 0.0, 'ต้องเป็นตัวเลขเท่านั้น'];
            }

            $val = round((float)$raw, 2);
            if ($min !== null && $val < (float)$min) {
                return [false, 0.0, "ค่าต้องไม่น้อยกว่า {$min}"];
            }
            if ($max !== null && $val > (float)$max) {
                return [false, 0.0, "ค่าต้องไม่เกิน {$max}"];
            }

            return [true, $val, ''];
        }

        return [true, trim((string)$raw), ''];
    }

    private function castToTypedValue(string $raw, string $type, mixed $fallback): mixed
    {
        $trimmed = trim($raw);
        if ($trimmed === '') {
            return $fallback;
        }

        return match ($type) {
            'int'   => is_numeric($trimmed) ? (int)$trimmed : (int)$fallback,
            'float' => is_numeric($trimmed) ? round((float)$trimmed, 2) : (float)$fallback,
            default => $trimmed,
        };
    }

    private function serializeValue(mixed $val, string $type): string
    {
        if ($type === 'float') {
            $formatted = rtrim(rtrim(number_format((float)$val, 2, '.', ''), '0'), '.');
            return $formatted === '' ? '0' : $formatted;
        }
        return (string)$val;
    }
}