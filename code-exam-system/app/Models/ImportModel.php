<?php

declare(strict_types=1);

final class ImportModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * อ่านไฟล์ CSV หรือ XLSX เป็นรายการแถวแบบ Associative Array (ใช้แถวแรกเป็น Header)
     *
     * @return array{headers: array<int, string>, rows: array<int, array{row_no: int, data: array<string, string>}>}|array{error: array{0:int,1:string,2:string}}
     */
    public function parseTabularFile(string $filePath, string $extension): array
    {
        $ext = strtolower($extension);
        if ($ext === 'csv') {
            $rawRows = $this->readCsvRows($filePath);
        } elseif ($ext === 'xlsx') {
            $rawRows = $this->readXlsxRows($filePath);
        } else {
            return ['error' => [422, 'UNSUPPORTED_FILE_TYPE', 'รองรับเฉพาะไฟล์ .csv และ .xlsx เท่านั้น']];
        }

        if (isset($rawRows['error'])) {
            return $rawRows;
        }

        if (count($rawRows) < 2) {
            return ['error' => [422, 'EMPTY_FILE', 'ไฟล์ไม่มีข้อมูลสำหรับนำเข้า (ต้องมีแถวหัวตารางและข้อมูลอย่างน้อย 1 แถว)']];
        }

        $headers = array_map(
            static fn(string $h): string => strtolower(trim(preg_replace('/^\xEF\xBB\xBF/', '', $h) ?? $h)),
            $rawRows[0]
        );

        $rows = [];
        $totalRaw = count($rawRows);
        for ($i = 1; $i < $totalRaw; $i++) {
            $vals = $rawRows[$i];
            $assoc = [];
            $hasAnyValue = false;

            foreach ($headers as $colIdx => $colName) {
                if ($colName === '') {
                    continue;
                }
                $val = isset($vals[$colIdx]) ? trim((string)$vals[$colIdx]) : '';
                if ($val !== '') {
                    $hasAnyValue = true;
                }
                $assoc[$colName] = $val;
            }

            if (!$hasAnyValue) {
                continue; // ข้ามแถวว่าง
            }

            $rows[] = [
                'row_no' => $i + 1, // เลขบรรทัดจริงในไฟล์ (เริ่มที่ 2)
                'data'   => $assoc,
            ];
        }

        if ($rows === []) {
            return ['error' => [422, 'EMPTY_FILE', 'ไม่พบแถวข้อมูลที่ใช้งานได้ในไฟล์']];
        }

        return [
            'headers' => $headers,
            'rows'    => $rows,
        ];
    }

    /**
     * นำเข้ารายวิชา (POST /api/import/courses)
     * คอลัมน์ที่รองรับ:
     *   - จำเป็น: code, name, (course_groups_id หรือ course_group_name หรือส่ง defaultGroupId)
     *   - ทางเลือก (สำหรับแผนการเรียน): program_versions_id, year_level, semester_no, is_required (1/0)
     */
    public function importCourses(
        array $rows,
        int $actorUserId,
        bool $dryRun = false,
        ?int $defaultGroupId = null,
        ?int $defaultProgramVersionId = null
    ): array {
        // โหลดรายวิชาที่มีอยู่แล้ว (รวมที่ถูก soft delete เพราะ UNIQUE index code คุมทั้งตาราง)
        $existingCourses = [];
        $deletedCourses  = [];
        $stmtCodes = $this->db->query("SELECT id_courses, UPPER(code) AS code, deleted_at FROM courses");
        foreach ($stmtCodes->fetchAll() as $c) {
            $codeKey = (string)$c['code'];
            $cid     = (int)$c['id_courses'];
            $existingCourses[$codeKey] = $cid;
            if ($c['deleted_at'] !== null) {
                $deletedCourses[$codeKey] = $cid;
            }
        }

        $groupsById   = [];
        $groupsByName = [];
        $stmtGroups = $this->db->query("SELECT id_course_groups, name FROM course_groups");
        foreach ($stmtGroups->fetchAll() as $g) {
            $gid = (int)$g['id_course_groups'];
            $groupsById[$gid] = $g['name'];
            $groupsByName[mb_strtolower(trim((string)$g['name']))] = $gid;
        }

        if ($defaultGroupId !== null && !isset($groupsById[$defaultGroupId])) {
            return ['error' => [404, 'COURSE_GROUP_NOT_FOUND', 'ไม่พบกลุ่มวิชาเริ่มต้น (course_groups_id) ที่ระบุ']];
        }

        // โหลด program_versions ที่มีอยู่
        $validPvIds = [];
        $stmtPv = $this->db->query("SELECT id_program_versions FROM program_versions");
        foreach ($stmtPv->fetchAll(PDO::FETCH_COLUMN) as $pv) {
            $validPvIds[(int)$pv] = true;
        }

        if ($defaultProgramVersionId !== null && !isset($validPvIds[$defaultProgramVersionId])) {
            return ['error' => [404, 'PROGRAM_VERSION_NOT_FOUND', 'ไม่พบรุ่นหลักสูตรเริ่มต้น (program_versions_id) ที่ระบุ']];
        }

        // โหลดคู่ (program_versions_id, courses_id) ที่มีอยู่แล้ว
        $existingPvc = [];
        $stmtPvc = $this->db->query("SELECT program_versions_id, courses_id FROM program_version_courses");
        foreach ($stmtPvc->fetchAll() as $row) {
            $existingPvc[(int)$row['program_versions_id'] . ':' . (int)$row['courses_id']] = true;
        }

        $seenInFile = [];
        $validRows  = [];
        $skipped    = [];
        $errors     = [];

        foreach ($rows as $entry) {
            $rowNo = $entry['row_no'];
            $d     = $entry['data'];

            $code       = strtoupper(trim($d['code'] ?? ($d['course_code'] ?? '')));
            $name       = trim($d['name'] ?? ($d['course_name'] ?? ''));
            $groupIdRaw = trim($d['course_groups_id'] ?? '');
            $groupName  = trim($d['course_group_name'] ?? '');

            $pvRaw         = trim($d['program_versions_id'] ?? '');
            $yearLevelRaw  = trim($d['year_level'] ?? '');
            $semesterNoRaw = trim($d['semester_no'] ?? ($d['semester'] ?? ''));
            $isRequiredRaw = trim($d['is_required'] ?? '');

            $rowErrors = [];
            if ($code === '' || mb_strlen($code) > 20) {
                $rowErrors[] = 'code ต้องมีความยาว 1-20 ตัวอักษร';
            }
            if ($name === '' || mb_strlen($name) > 150) {
                $rowErrors[] = 'name ต้องมีความยาว 1-150 ตัวอักษร';
            }

            $existingCourseId = $existingCourses[$code] ?? null;

            $resolvedGroupId = null;
            $newGroupName    = null;

            // ถ้าวิชามีอยู่แล้ว (และไม่ได้ถูก soft-delete): หากไม่ผูกหลักสูตร หรือผูกเข้าหลักสูตรนี้ไปแล้ว ให้ข้าม
            if ($existingCourseId === null || isset($deletedCourses[$code])) {
                if ($groupIdRaw !== '') {
                    if (!ctype_digit($groupIdRaw) || !isset($groupsById[(int)$groupIdRaw])) {
                        $rowErrors[] = "ไม่พบ course_groups_id = {$groupIdRaw} ในระบบ";
                    } else {
                        $resolvedGroupId = (int)$groupIdRaw;
                    }
                } elseif ($groupName !== '') {
                    if (mb_strlen($groupName) > 100) {
                        $rowErrors[] = 'course_group_name ต้องไม่เกิน 100 ตัวอักษร';
                    } else {
                        $lowerName = mb_strtolower($groupName);
                        if (isset($groupsByName[$lowerName])) {
                            $resolvedGroupId = $groupsByName[$lowerName];
                        } else {
                            $newGroupName = $groupName;
                        }
                    }
                } elseif ($defaultGroupId !== null) {
                    $resolvedGroupId = $defaultGroupId;
                } else {
                    $rowErrors[] = 'กรุณาระบุ course_groups_id หรือ course_group_name';
                }
            }

            // ตรวจสอบข้อมูลแผนการเรียน (ทางเลือก)
            $resolvedPvId = null;
            if ($pvRaw !== '') {
                if (!ctype_digit($pvRaw) || !isset($validPvIds[(int)$pvRaw])) {
                    $rowErrors[] = "ไม่พบ program_versions_id = {$pvRaw} ในระบบ";
                } else {
                    $resolvedPvId = (int)$pvRaw;
                }
            } elseif ($defaultProgramVersionId !== null) {
                $resolvedPvId = $defaultProgramVersionId;
            }

            $resolvedYearLevel  = null;
            $resolvedSemesterNo = null;
            $resolvedIsRequired = 1;

            if ($yearLevelRaw !== '') {
                if (!ctype_digit($yearLevelRaw) || (int)$yearLevelRaw < 1 || (int)$yearLevelRaw > 8) {
                    $rowErrors[] = 'year_level ต้องเป็นตัวเลข 1-8';
                } else {
                    $resolvedYearLevel = (int)$yearLevelRaw;
                }
            }

            if ($semesterNoRaw !== '') {
                if (!ctype_digit($semesterNoRaw) || (int)$semesterNoRaw < 1 || (int)$semesterNoRaw > 3) {
                    $rowErrors[] = 'semester_no ต้องเป็นตัวเลข 1-3';
                } else {
                    $resolvedSemesterNo = (int)$semesterNoRaw;
                }
            }

            if ($isRequiredRaw !== '') {
                $lowerReq = strtolower($isRequiredRaw);
                if (in_array($lowerReq, ['1', 'true', 'yes', 'required'], true)) {
                    $resolvedIsRequired = 1;
                } elseif (in_array($lowerReq, ['0', 'false', 'no', 'elective'], true)) {
                    $resolvedIsRequired = 0;
                } else {
                    $rowErrors[] = 'is_required ต้องเป็น 1 หรือ 0';
                }
            }

            if ($rowErrors !== []) {
                $errors[] = [
                    'row_no'  => $rowNo,
                    'code'    => $code,
                    'reasons' => $rowErrors,
                ];
                continue;
            }

            $dedupKey = $code . '|' . ($resolvedPvId ?? 0);
            if (isset($seenInFile[$dedupKey])) {
                $skipped[] = [
                    'row_no' => $rowNo,
                    'code'   => $code,
                    'reason' => 'รหัสวิชาซ้ำกันภายในไฟล์นำเข้า',
                ];
                continue;
            }
            $seenInFile[$dedupKey] = true;

            // ถ้าวิชามีอยู่แล้ว: หากไม่ผูกหลักสูตร หรือผูกเข้าหลักสูตรนี้ไปแล้ว ให้ข้าม
            if ($existingCourseId !== null && !isset($deletedCourses[$code])) {
                if ($resolvedPvId === null) {
                    $skipped[] = [
                        'row_no' => $rowNo,
                        'code'   => $code,
                        'reason' => 'รหัสวิชานี้มีอยู่ในระบบแล้ว',
                    ];
                    continue;
                }
                if (isset($existingPvc[$resolvedPvId . ':' . $existingCourseId])) {
                    $skipped[] = [
                        'row_no' => $rowNo,
                        'code'   => $code,
                        'reason' => 'รายวิชานี้ผูกอยู่ในรุ่นหลักสูตรนี้แล้ว',
                    ];
                    continue;
                }
            }

            $validRows[] = [
                'row_no'              => $rowNo,
                'existing_course_id'  => $existingCourseId,
                'code'                => $code,
                'name'                => $name,
                'course_groups_id'    => $resolvedGroupId,
                'new_group_name'      => $newGroupName,
                'program_versions_id' => $resolvedPvId,
                'year_level'          => $resolvedYearLevel,
                'semester_no'         => $resolvedSemesterNo,
                'is_required'         => $resolvedIsRequired,
            ];
        }

        if ($dryRun) {
            return [
                'data' => [
                    'dry_run'        => true,
                    'total_rows'     => count($rows),
                    'valid_count'    => count($validRows),
                    'inserted_count' => 0,
                    'skipped_count'  => count($skipped),
                    'error_count'    => count($errors),
                    'preview_valid'  => $validRows,
                    'skipped'        => $skipped,
                    'errors'         => $errors,
                ],
            ];
        }

        $insertedItems = [];
        $linkedCount   = 0;

        $this->db->beginTransaction();
        try {
            $stmtCreateGroup = $this->db->prepare("
                INSERT INTO course_groups (name, created_at)
                VALUES (:name, NOW())
            ");
            $stmtInsertCourse = $this->db->prepare("
                INSERT INTO courses (
                    course_groups_id, created_by, code, name, created_at, updated_at
                ) VALUES (
                    :gid, :created_by, :code, :name, NOW(), NOW()
                )
            ");
            $stmtInsertPvc = $this->db->prepare("
                INSERT INTO program_version_courses (
                    program_versions_id, courses_id, year_level, semester_no, is_required
                ) VALUES (
                    :pv_id, :course_id, :year_level, :semester_no, :is_required
                )
            ");

            foreach ($validRows as $item) {
                $courseId = $item['existing_course_id'] ?? ($existingCourses[$item['code']] ?? null);
                $gid      = $item['course_groups_id'];

                if ($courseId !== null && isset($deletedCourses[$item['code']])) {
                    $this->db->prepare("
                        UPDATE courses
                        SET deleted_at = NULL,
                            name = :name,
                            course_groups_id = COALESCE(:gid, course_groups_id),
                            updated_at = NOW()
                        WHERE id_courses = :id
                    ")->execute([
                        ':name' => $item['name'],
                        ':gid'  => $gid,
                        ':id'   => $courseId,
                    ]);
                    unset($deletedCourses[$item['code']]);
                } elseif ($courseId === null) {
                    if ($gid === null && $item['new_group_name'] !== null) {
                        $lowerName = mb_strtolower($item['new_group_name']);
                        if (isset($groupsByName[$lowerName])) {
                            $gid = $groupsByName[$lowerName];
                        } else {
                            $stmtCreateGroup->execute([':name' => $item['new_group_name']]);
                            $gid = (int)$this->db->lastInsertId();
                            $groupsByName[$lowerName] = $gid;
                        }
                    }

                    $stmtInsertCourse->execute([
                        ':gid'        => $gid,
                        ':created_by' => $actorUserId,
                        ':code'       => $item['code'],
                        ':name'       => $item['name'],
                    ]);
                    $courseId = (int)$this->db->lastInsertId();
                    $existingCourses[$item['code']] = $courseId;
                }

                $pvcId = null;
                if ($item['program_versions_id'] !== null) {
                    $pvcKey = $item['program_versions_id'] . ':' . $courseId;
                    if (!isset($existingPvc[$pvcKey])) {
                        $stmtInsertPvc->execute([
                            ':pv_id'       => $item['program_versions_id'],
                            ':course_id'   => $courseId,
                            ':year_level'  => $item['year_level'],
                            ':semester_no' => $item['semester_no'],
                            ':is_required' => $item['is_required'],
                        ]);
                        $pvcId = (int)$this->db->lastInsertId();
                        $existingPvc[$pvcKey] = true;
                        $linkedCount++;
                    }
                }

                $insertedItems[] = [
                    'row_no'                     => $item['row_no'],
                    'id_courses'                 => $courseId,
                    'code'                       => $item['code'],
                    'name'                       => $item['name'],
                    'course_groups_id'           => $gid,
                    'program_versions_id'        => $item['program_versions_id'],
                    'id_program_version_courses' => $pvcId,
                    'year_level'                 => $item['year_level'],
                    'semester_no'                => $item['semester_no'],
                    'is_required'                => $item['is_required'],
                ];
            }

            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }

        return [
            'data' => [
                'dry_run'        => false,
                'total_rows'     => count($rows),
                'valid_count'    => count($validRows),
                'inserted_count' => count($insertedItems),
                'linked_count'   => $linkedCount,
                'skipped_count'  => count($skipped),
                'error_count'    => count($errors),
                'inserted'       => $insertedItems,
                'skipped'        => $skipped,
                'errors'         => $errors,
            ],
        ];
    }

    /**
     * นำเข้านิสิต (POST /api/import/students)
     * คอลัมน์ที่รองรับ:
     *   - จำเป็น: student_code (8 หลัก), email, display_name
     *   - ทางเลือก: password (ขั้นต่ำ 6 ตัวอักษร; หากไม่ระบุจะสุ่มรหัสผ่านชั่วคราวให้), program_versions_id, admission_year (>=2500), current_year_level (1-8), started_at (หลายรูปแบบวันที่และปี พ.ศ.)
     */
    public function importStudents(
        array $rows,
        bool $dryRun = false,
        ?int $defaultProgramVersionId = null,
        ?int $defaultAdmissionYear = null,
        ?int $defaultAcademicTermId = null
    ): array {
        $studentRoleId = $this->findRoleIdByName('student');
        if ($studentRoleId === null) {
            return ['error' => [500, 'STUDENT_ROLE_MISSING', 'ไม่พบบทบาท student ในตาราง roles']];
        }

        // โหลด program_versions ที่มีอยู่
        $validPvIds = [];
        $stmtPv = $this->db->query("SELECT id_program_versions FROM program_versions");
        foreach ($stmtPv->fetchAll(PDO::FETCH_COLUMN) as $pv) {
            $validPvIds[(int)$pv] = true;
        }

        if ($defaultProgramVersionId !== null && !isset($validPvIds[$defaultProgramVersionId])) {
            return ['error' => [404, 'PROGRAM_VERSION_NOT_FOUND', 'ไม่พบรุ่นหลักสูตรเริ่มต้น (program_versions_id) ที่ระบุ']];
        }

        // โหลดอีเมลและรหัสนิสิตที่มีอยู่แล้วในระบบ (รวมทุกแถวเพราะ UNIQUE index คุมทั้งตาราง)
        $existingEmails = [];
        $existingCodes  = [];
        $stmtUsers = $this->db->query("SELECT LOWER(email) AS email, student_code FROM users");
        foreach ($stmtUsers->fetchAll() as $u) {
            $existingEmails[(string)$u['email']] = true;
            if ($u['student_code'] !== null && $u['student_code'] !== '') {
                $existingCodes[(string)$u['student_code']] = true;
            }
        }

        $seenEmails = [];
        $seenCodes  = [];
        $validRows  = [];
        $skipped    = [];
        $errors     = [];

        $today = date('Y-m-d');
        $currentThaiYear = (int)date('Y') + 543;

        // ดึงปีการศึกษาของภาคเรียนที่ active ล่าสุด (ใช้คำนวณชั้นปีอัตโนมัติ)
        $activeYearRaw = $this->db->query("
            SELECT academic_year
            FROM academic_terms
            WHERE status = 'active'
            ORDER BY academic_year DESC, term_no DESC
            LIMIT 1
        ")->fetchColumn();
        $activeAcademicYear = ($activeYearRaw !== false && (int)$activeYearRaw >= 2500)
            ? (int)$activeYearRaw
            : $currentThaiYear;

        foreach ($rows as $entry) {
            $rowNo = $entry['row_no'];
            $d     = $entry['data'];

            $studentCode = trim($d['student_code'] ?? '');
            $email       = strtolower(trim($d['email'] ?? ''));
            $displayName = trim($d['display_name'] ?? ($d['name'] ?? ''));
            $password    = trim($d['password'] ?? '');
            $pvRaw       = trim($d['program_versions_id'] ?? '');
            $admYearRaw  = trim($d['admission_year'] ?? '');
            $yearLvlRaw  = trim($d['current_year_level'] ?? ($d['year_level'] ?? ''));
            $startedAt   = trim($d['started_at'] ?? '');

            $rowErrors = [];
            if (!preg_match('/^[0-9]{8}$/', $studentCode)) {
                $rowErrors[] = 'student_code ต้องเป็นตัวเลข 8 หลัก';
            }
            if ($email === '' || mb_strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
                $rowErrors[] = 'รูปแบบ email ไม่ถูกต้อง';
            }
            if ($displayName === '' || mb_strlen($displayName) > 100) {
                $rowErrors[] = 'display_name ต้องมีความยาว 1-100 ตัวอักษร';
            }
            if ($password !== '' && strlen($password) < 6) {
                $rowErrors[] = 'password ต้องมีความยาวอย่างน้อย 6 ตัวอักษร';
            }

            // 3) บังคับต้องมีรุ่นหลักสูตร (จากคอลัมน์ในไฟล์ หรือ defaultProgramVersionId)
            $resolvedPvId = null;
            if ($pvRaw !== '') {
                if (!ctype_digit($pvRaw) || !isset($validPvIds[(int)$pvRaw])) {
                    $rowErrors[] = "ไม่พบ program_versions_id = {$pvRaw} ในระบบ";
                } else {
                    $resolvedPvId = (int)$pvRaw;
                }
            } elseif ($defaultProgramVersionId !== null) {
                $resolvedPvId = $defaultProgramVersionId;
            } else {
                $rowErrors[] = 'กรุณาระบุรุ่นหลักสูตร (program_versions_id)';
            }

            $resolvedAdmYear = null;
            $resolvedYearLvl = 1;
            $resolvedStartAt = $today;

            if ($resolvedPvId !== null) {
                // 2) ถ้าไม่ส่ง admission_year ให้ใช้ defaultAdmissionYear หรือคำนวณจากรหัสนิสิต 2 หลักแรก (เช่น 66xxxxxx -> 2566)
                if ($admYearRaw !== '') {
                    if (!ctype_digit($admYearRaw) || (int)$admYearRaw < 2500) {
                        $rowErrors[] = 'admission_year ต้องเป็นปี พ.ศ. ตั้งแต่ 2500 ขึ้นไป';
                    } else {
                        $resolvedAdmYear = (int)$admYearRaw;
                    }
                } elseif ($defaultAdmissionYear !== null) {
                    $resolvedAdmYear = $defaultAdmissionYear;
                } elseif (preg_match('/^[0-9]{2}/', $studentCode, $mCode)) {
                    $resolvedAdmYear = 2500 + (int)$mCode[0];
                } else {
                    $resolvedAdmYear = $activeAcademicYear;
                }

                // 1) ถ้าไม่ส่ง current_year_level ให้คำนวณจาก (ปีการศึกษาที่ active - admission_year + 1) จำกัดช่วง 1-8
                if ($yearLvlRaw !== '') {
                    if (!ctype_digit($yearLvlRaw) || (int)$yearLvlRaw < 1 || (int)$yearLvlRaw > 8) {
                        $rowErrors[] = 'current_year_level ต้องอยู่ระหว่าง 1 ถึง 8';
                    } else {
                        $resolvedYearLvl = (int)$yearLvlRaw;
                    }
                } elseif ($resolvedAdmYear !== null) {
                    $resolvedYearLvl = max(1, min(8, ($activeAcademicYear - $resolvedAdmYear) + 1));
                }

                if ($startedAt !== '') {
                    $normalizedDate = $this->normalizeDate($startedAt);
                    if ($normalizedDate === null) {
                        $rowErrors[] = 'รูปแบบวันที่ started_at ไม่ถูกต้อง (รองรับ YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, ปี พ.ศ. และวันที่จาก Excel)';
                    } else {
                        $resolvedStartAt = $normalizedDate;
                    }
                }
            }

            if ($rowErrors !== []) {
                $errors[] = [
                    'row_no'       => $rowNo,
                    'student_code' => $studentCode,
                    'email'        => $email,
                    'reasons'      => $rowErrors,
                ];
                continue;
            }

            if (isset($seenEmails[$email]) || isset($seenCodes[$studentCode])) {
                $skipped[] = [
                    'row_no'       => $rowNo,
                    'student_code' => $studentCode,
                    'email'        => $email,
                    'reason'       => 'อีเมลหรือรหัสนิสิตซ้ำกันภายในไฟล์นำเข้า',
                ];
                continue;
            }
            $seenEmails[$email] = true;
            $seenCodes[$studentCode] = true;

            if (isset($existingEmails[$email]) || isset($existingCodes[$studentCode])) {
                $skipped[] = [
                    'row_no'       => $rowNo,
                    'student_code' => $studentCode,
                    'email'        => $email,
                    'reason'       => 'อีเมลหรือรหัสนิสิตนี้มีอยู่ในระบบแล้ว',
                ];
                continue;
            }

            $isGeneratedPassword = ($password === '');
            $plainPassword       = $isGeneratedPassword ? bin2hex(random_bytes(5)) : $password;

            $termIdRaw   = trim($d['academic_terms_id'] ?? '');
            $coursesRaw  = trim($d['courses'] ?? ($d['course_code'] ?? ''));
            $sectionRaw  = trim($d['section_no'] ?? '');

            $resolvedTermId = ($termIdRaw !== '' && ctype_digit($termIdRaw))
                ? (int)$termIdRaw
                : $defaultAcademicTermId;

            $coursePairs = [];
            if ($coursesRaw !== '') {
                foreach (preg_split('/[;,]+/', $coursesRaw) ?: [] as $token) {
                    $token = trim($token);
                    if ($token === '') {
                        continue;
                    }
                    $parts = explode(':', $token, 2);
                    $cCode = strtoupper(trim($parts[0]));
                    $cSec  = isset($parts[1]) ? trim($parts[1]) : ($sectionRaw !== '' ? $sectionRaw : null);
                    if ($cCode !== '') {
                        $coursePairs[] = ['course_code' => $cCode, 'section_no' => $cSec];
                    }
                }
            }

            $validRows[] = [
                'row_no'              => $rowNo,
                'student_code'        => $studentCode,
                'email'               => $email,
                'display_name'        => $displayName,
                'plain_password'      => $plainPassword,
                'generated_password'  => $isGeneratedPassword ? $plainPassword : null,
                'program_versions_id' => $resolvedPvId,
                'admission_year'      => $resolvedAdmYear,
                'current_year_level'  => $resolvedYearLvl,
                'started_at'          => $resolvedStartAt,
                'academic_terms_id'   => $resolvedTermId,
                'courses'             => $coursePairs,


            ];
        }

        if ($dryRun) {
            $preview = array_map(static function (array $r): array {
                unset($r['plain_password'], $r['generated_password']);
                return $r;
            }, $validRows);

            return [
                'data' => [
                    'dry_run'        => true,
                    'total_rows'     => count($rows),
                    'valid_count'    => count($validRows),
                    'inserted_count' => 0,
                    'skipped_count'  => count($skipped),
                    'error_count'    => count($errors),
                    'preview_valid'  => $preview,
                    'skipped'        => $skipped,
                    'errors'         => $errors,
                ],
            ];
        }

        $insertedItems = [];
        $this->db->beginTransaction();
        try {
            $stmtUser = $this->db->prepare("
                INSERT INTO users (
                    email, student_code, display_name, active, password_hash, created_at, updated_at
                ) VALUES (
                    :email, :student_code, :display_name, 1, :password_hash, NOW(), NOW()
                )
            ");
            $stmtRole = $this->db->prepare("
                INSERT INTO user_roles (users_id, roles_id)
                VALUES (:uid, :rid)
            ");
            $stmtEnroll = $this->db->prepare("
                INSERT INTO student_program_enrollments (
                    users_id, program_versions_id, admission_year,
                    current_year_level, status, started_at, graduated_at
                ) VALUES (
                    :uid, :pv_id, :adm_year,
                    :year_lvl, 'studying', :started_at, NULL
                )
            ");

            foreach ($validRows as $item) {
                $stmtUser->execute([
                    ':email'         => $item['email'],
                    ':student_code'  => $item['student_code'],
                    ':display_name'  => $item['display_name'],
                    ':password_hash' => password_hash($item['plain_password'], PASSWORD_BCRYPT),
                ]);

                $newUserId = (int)$this->db->lastInsertId();

                $stmtRole->execute([
                    ':uid' => $newUserId,
                    ':rid' => $studentRoleId,
                ]);

                $enrollmentId = null;
                if ($item['program_versions_id'] !== null) {
                    $stmtEnroll->execute([
                        ':uid'        => $newUserId,
                        ':pv_id'      => $item['program_versions_id'],
                        ':adm_year'   => $item['admission_year'],
                        ':year_lvl'   => $item['current_year_level'],
                        ':started_at' => $item['started_at'],
                    ]);
                    $enrollmentId = (int)$this->db->lastInsertId();
                }

                $courseSync = null;
                if ($enrollmentId !== null && $item['academic_terms_id'] !== null && !empty($item['courses'])) {
                    $registry   = new StudentRegistryService();
                    $syncResult = $registry->syncCourses(
                        $newUserId,
                        $enrollmentId,
                        (int)$item['academic_terms_id'],
                        $item['courses'],
                        false, // dryRun = false
                        false  // useTransaction = false (ใช้ transaction ของ ImportModel ด้านนอก)
                    );
                    $courseSync = $syncResult['data'] ?? null;
                }

                $insertedItems[] = [
                    'row_no'         => $item['row_no'],
                    'id_users'       => $newUserId,
                    'student_code'   => $item['student_code'],
                    'email'          => $item['email'],
                    'display_name'   => $item['display_name'],
                    'id_enrollments' => $enrollmentId,
                    'temp_password'  => $item['generated_password'],
                    'course_sync'    => $courseSync, // <--- เพิ่มบรรทัดนี้
                ];
            }

            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }

        return [
            'data' => [
                'dry_run'        => false,
                'total_rows'     => count($rows),
                'valid_count'    => count($validRows),
                'inserted_count' => count($insertedItems),
                'skipped_count'  => count($skipped),
                'error_count'    => count($errors),
                'inserted'       => $insertedItems,
                'skipped'        => $skipped,
                'errors'         => $errors,
            ],
        ];
    }

    /**
     * อ่านไฟล์ CSV (รองรับ UTF-8 BOM และแปลง TIS-620/Windows-874 อัตโนมัติกรณีเปิดจาก Excel ภาษาไทย)
     */
    private function readCsvRows(string $filePath): array
    {

        $raw = file_get_contents($filePath);
        if ($raw === false) {
            return ['error' => [400, 'FILE_READ_ERROR', 'ไม่สามารถอ่านไฟล์ CSV ได้']];
        }

        if (!mb_check_encoding($raw, 'UTF-8')) {
            $converted = @iconv('WINDOWS-874', 'UTF-8//IGNORE', $raw);
            if ($converted !== false) {
                $raw = $converted;
            }
        }

        $stream = fopen('php://temp', 'r+');
        if ($stream === false) {
            return ['error' => [500, 'STREAM_ERROR', 'ไม่สามารถเปิดหน่วยความจำชั่วคราวได้']];
        }

        fwrite($stream, $raw);
        rewind($stream);

        $rows = [];
        while (($row = fgetcsv($stream, 0, ',', '"', '\\')) !== false) {
            $rows[] = array_map(static fn($v): string => (string)$v, $row);
        }
        fclose($stream);

        return $rows;
    }

    /**
     * อ่านไฟล์ XLSX (Sheet แรก) ด้วย ZipArchive + SimpleXML โดยไม่ต้องติดตั้ง Composer เพิ่ม
     */
    private function readXlsxRows(string $filePath): array
    {
        if (!class_exists('ZipArchive')) {
            return ['error' => [500, 'ZIP_EXTENSION_MISSING', 'เซิร์ฟเวอร์ยังไม่เปิดใช้งาน PHP ZipArchive สำหรับอ่านไฟล์ .xlsx']];
        }

        $zip = new ZipArchive();
        if ($zip->open($filePath) !== true) {
            return ['error' => [422, 'INVALID_XLSX', 'ไฟล์ .xlsx เสียหายหรือไม่ใช่รูปแบบ Excel ที่ถูกต้อง']];
        }

        $sharedStrings = [];
        $ssXml = $zip->getFromName('xl/sharedStrings.xml');
        if ($ssXml !== false) {
            $ss = @simplexml_load_string($ssXml);
            if ($ss !== false) {
                foreach ($ss->si as $si) {
                    if (isset($si->t)) {
                        $sharedStrings[] = (string)$si->t;
                    } else {
                        $text = '';
                        foreach ($si->r as $r) {
                            $text .= (string)$r->t;
                        }
                        $sharedStrings[] = $text;
                    }
                }
            }
        }

        $sheetXml = $zip->getFromName('xl/worksheets/sheet1.xml');
        $zip->close();

        if ($sheetXml === false) {
            return ['error' => [422, 'INVALID_XLSX', 'ไม่พบข้อมูลชีตแรก (sheet1.xml) ในไฟล์ .xlsx']];
        }

        $sheet = @simplexml_load_string($sheetXml);
        if ($sheet === false || !isset($sheet->sheetData)) {
            return ['error' => [422, 'INVALID_XLSX', 'ไม่สามารถอ่านโครงสร้าง XML ของไฟล์ .xlsx ได้']];
        }

        $rows = [];
        foreach ($sheet->sheetData->row as $rowNode) {
            $rowData = [];
            $maxCol  = -1;

            foreach ($rowNode->c as $cell) {
                $ref = (string)$cell['r'];
                $colLetters = preg_replace('/[0-9]+/', '', $ref) ?? '';
                $colIdx = $colLetters !== '' ? $this->columnLettersToIndex($colLetters) : ($maxCol + 1);
                if ($colIdx > $maxCol) {
                    $maxCol = $colIdx;
                }

                $type = (string)$cell['t'];
                if ($type === 's') {
                    $idx = (int)$cell->v;
                    $val = $sharedStrings[$idx] ?? '';
                } elseif ($type === 'inlineStr') {
                    $val = (string)($cell->is->t ?? '');
                } else {
                    $val = (string)($cell->v ?? '');
                }

                $rowData[$colIdx] = $val;
            }

            if ($maxCol >= 0) {
                $normalized = [];
                for ($c = 0; $c <= $maxCol; $c++) {
                    $normalized[] = $rowData[$c] ?? '';
                }
                $rows[] = $normalized;
            }
        }

        return $rows;
    }

    private function columnLettersToIndex(string $letters): int
    {
        $letters = strtoupper($letters);
        $len = strlen($letters);
        $index = 0;
        for ($i = 0; $i < $len; $i++) {
            $index = ($index * 26) + (ord($letters[$i]) - ord('A') + 1);
        }
        return max(0, $index - 1);
    }

    private function findRoleIdByName(string $name): ?int
    {
        $stmt = $this->db->prepare("SELECT id_roles FROM roles WHERE name = :name LIMIT 1");
        $stmt->execute([':name' => $name]);
        $val = $stmt->fetchColumn();
        return $val !== false ? (int)$val : null;
    }

    /**
     * แปลงวันที่หลายรูปแบบให้เป็น YYYY-MM-DD (ค.ศ.)
     * รองรับ: YYYY-MM-DD, YYYY/MM/DD, DD/MM/YYYY, DD-MM-YYYY, ปี พ.ศ. และเลข Excel Serial Date
     */
    private function normalizeDate(string $raw): ?string
    {
        $value = trim($raw);
        if ($value === '') {
            return null;
        }

        // 1. รองรับเลข Excel Serial Date (เช่น 45078 หรือ 45078.0 จากไฟล์ .xlsx)
        if (preg_match('/^\d{4,6}(\.\d+)?$/', $value)) {
            $serial = (float)$value;
            if ($serial >= 1000 && $serial <= 100000) {
                $base = new DateTimeImmutable('1899-12-30');
                return $base->modify('+' . (int)floor($serial) . ' days')->format('Y-m-d');
            }
        }

        // ตัดเวลาท้ายวันที่ออกหากมี (เช่น 2023-06-01 00:00:00 หรือ 2023-06-01T00:00:00)
        $datePart = preg_split('/[\sT]+/', $value)[0] ?? $value;

        // 2. รูปแบบขึ้นต้นด้วยปี: YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD (รองรับปี พ.ศ.)
        if (preg_match('/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})$/', $datePart, $m)) {
            $y = (int)$m[1];
            $mo = (int)$m[2];
            $d = (int)$m[3];
            if ($y >= 2400) {
                $y -= 543;
            }
            if ($y >= 1900 && $y <= 2100 && checkdate($mo, $d, $y)) {
                return sprintf('%04d-%02d-%02d', $y, $mo, $d);
            }
            return null;
        }

        // 3. รูปแบบขึ้นต้นด้วยวัน: DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (รองรับปี พ.ศ. และ fallback กรณี MM/DD/YYYY)
        if (preg_match('/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/', $datePart, $m)) {
            $d = (int)$m[1];
            $mo = (int)$m[2];
            $y = (int)$m[3];
            if ($y >= 2400) {
                $y -= 543;
            }
            if ($y < 1900 || $y > 2100) {
                return null;
            }
            if (checkdate($mo, $d, $y)) {
                return sprintf('%04d-%02d-%02d', $y, $mo, $d);
            }
            // กรณีไฟล์ส่งมาเป็น MM/DD/YYYY (เช่น 06/25/2023)
            if (checkdate($d, $mo, $y)) {
                return sprintf('%04d-%02d-%02d', $y, $d, $mo);
            }
            return null;
        }

        return null;
    }
}
