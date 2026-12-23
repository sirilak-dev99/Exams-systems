<?php

declare(strict_types=1);

final class ScoreCapService
{
    public const VALID_POLICIES = ['full', 'half', 'pass_threshold'];

    /**
     * คำนวณคะแนนสุทธิหลังใช้เพดานสอบซ่อม
     *
     * - full           : ได้คะแนนตามจริง (rawScore)
     * - half           : แบบ A ไม่เกิน 50% ของคะแนนเต็ม (min(rawScore, maxScore * 0.5))
     * - pass_threshold : ไม่เกินเกณฑ์ผ่านของรายวิชา (min(rawScore, maxScore * (passPercent / 100)))
     */
    public static function applyScoreCap(
        float $rawScore,
        float $maxScore,
        ?string $policy,
        ?float $passPercent = null
    ): float {
        $raw = max(0.0, round($rawScore, 2));
        $max = max(0.0, round($maxScore, 2));

        if ($max <= 0.0) {
            return $raw;
        }

        $normalized = strtolower(trim((string)($policy ?? 'full')));

        $capped = match ($normalized) {
            'half'           => min($raw, round($max * 0.5, 2)),
            'pass_threshold' => ($passPercent !== null && $passPercent >= 0.0)
                ? min($raw, round($max * ($passPercent / 100.0), 2))
                : $raw,
            default          => $raw,
        };

        return round(max(0.0, $capped), 2);
    }

    /**
     * ดึงนโยบายเพดานคะแนนจาก grant และ pass_percent ของรายวิชา
     *
     * @return array{score_cap_policy: string, pass_percent: ?float}
     */
    public static function resolvePolicyForAttempt(PDO $db, array $attempt): array
    {
        $grantId = isset($attempt['exam_eligibility_grant_id']) && $attempt['exam_eligibility_grant_id'] !== null
            ? (int)$attempt['exam_eligibility_grant_id']
            : 0;
        $offeringId = isset($attempt['course_offerings_id']) && $attempt['course_offerings_id'] !== null
            ? (int)$attempt['course_offerings_id']
            : 0;

        $policy = 'full';
        if ($grantId > 0) {
            $stmtG = $db->prepare("
                SELECT score_cap_policy
                FROM exam_eligibility_grants
                WHERE id_exam_eligibility_grants = :gid
                LIMIT 1
            ");
            $stmtG->execute([':gid' => $grantId]);
            $gPolicy = $stmtG->fetchColumn();
            if ($gPolicy !== false && $gPolicy !== null && trim((string)$gPolicy) !== '') {
                $policy = strtolower(trim((string)$gPolicy));
            }
        }

        $passPercent = null;
        if ($offeringId > 0) {
            $stmtO = $db->prepare("
                SELECT pass_percent
                FROM course_offerings
                WHERE id_course_offerings = :oid
                LIMIT 1
            ");
            $stmtO->execute([':oid' => $offeringId]);
            $pp = $stmtO->fetchColumn();
            if ($pp !== false && $pp !== null && is_numeric((string)$pp)) {
                $passPercent = (float)$pp;
            }
        }

        return [
            'score_cap_policy' => in_array($policy, self::VALID_POLICIES, true) ? $policy : 'full',
            'pass_percent'     => $passPercent,
        ];
    }
}