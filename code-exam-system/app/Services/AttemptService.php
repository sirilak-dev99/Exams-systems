<?php

declare(strict_types=1);

final class AttemptService
{
    private AttemptModel $attemptModel;
    private IdempotencyModel $idempotencyModel;

    public function __construct(
        ?AttemptModel $attemptModel = null,
        ?IdempotencyModel $idempotencyModel = null
    ) {
        $this->attemptModel     = $attemptModel ?? new AttemptModel();
        $this->idempotencyModel = $idempotencyModel ?? new IdempotencyModel();
    }

    /**
     * @return array<string, mixed>
     */
    public function startAttempt(
        int $examId,
        int $userId,
        ?string $accessCode,
        ?string $ipAddress,
        ?string $userAgent
    ): array {
        return $this->attemptModel->startAttempt($examId, $userId, $accessCode, $ipAddress, $userAgent);
    }

    /**
     * @return array<string, mixed>
     */
    public function resumeAttempt(
        int $attemptId,
        int $userId,
        ?string $accessCode,
        ?string $ipAddress,
        ?string $userAgent,
        bool $confirmReentry
    ): array {
        return $this->attemptModel->resumeAttempt(
            $attemptId,
            $userId,
            $accessCode,
            $ipAddress,
            $userAgent,
            $confirmReentry
        );
    }

    /**
     * @param array<int, int> $selectedOptionIds
     * @return array<string, mixed>
     */
    public function saveAnswer(
        int $userId,
        int $attemptId,
        ?string $idemKey,
        int $examQuestionId,
        ?string $answerText,
        array $selectedOptionIds,
        string $saveMode,
        ?int $displayedOrder,
        ?int $sequence,
        ?string $ipAddress,
        ?string $userAgent
    ): array {
        $recordId = 0;
        if ($idemKey !== null) {
            $sortedOpts = $selectedOptionIds;
            sort($sortedOpts);
            $requestHash = hash('sha256', (string)json_encode([
                'exam_question_id'    => $examQuestionId,
                'answer_text'         => $answerText,
                'selected_option_ids' => $sortedOpts,
                'save_mode'           => $saveMode,
                'displayed_order'     => $displayedOrder,
            ], JSON_UNESCAPED_UNICODE));

            $claim = $this->idempotencyModel->claimOrFetch(
                $userId,
                $attemptId,
                'save_answer',
                $idemKey,
                $requestHash
            );

            if (isset($claim['replay']) && is_array($claim['replay'])) {
                return ['replay' => $claim['replay']];
            }
            $recordId = (int)($claim['record_id'] ?? 0);
        }

        try {
            $result = $this->attemptModel->upsertAnswer(
                $attemptId,
                $userId,
                $examQuestionId,
                $answerText,
                $selectedOptionIds,
                $saveMode,
                $displayedOrder,
                $ipAddress,
                $userAgent,
                $sequence
            );

            if (isset($result['error']) && is_array($result['error'])) {
                [$status, $code, $message] = $result['error'];
                $errObj = ['code' => $code, 'message' => $message];
                if ($recordId > 0) {
                    if ((int)$status >= 500 || in_array((int)$status, [423, 429], true)) {
                        $this->idempotencyModel->releaseFailed($recordId);
                    } else {
                        $this->idempotencyModel->markCompleted($recordId, (int)$status, null, $errObj);
                    }
                }
                return $result;
            }

            if ($recordId > 0) {
                $this->idempotencyModel->markCompleted($recordId, 200, $result['data'] ?? null, null);
            }

            return $result;
        } catch (Throwable $e) {
            if ($recordId > 0) {
                $this->idempotencyModel->releaseFailed($recordId);
            }
            throw $e;
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function submitAttempt(
        int $userId,
        int $attemptId,
        ?string $idemKey,
        ?string $ipAddress,
        ?string $userAgent
    ): array {
        $recordId = 0;
        if ($idemKey !== null) {
            $requestHash = hash('sha256', (string)json_encode([
                'attempt_id' => $attemptId,
                'action'     => 'submit_attempt',
            ], JSON_UNESCAPED_UNICODE));

            $claim = $this->idempotencyModel->claimOrFetch(
                $userId,
                $attemptId,
                'submit_attempt',
                $idemKey,
                $requestHash
            );

            if (isset($claim['replay']) && is_array($claim['replay'])) {
                return ['replay' => $claim['replay']];
            }
            $recordId = (int)($claim['record_id'] ?? 0);
        }

        try {
            $result = $this->attemptModel->submitAttempt($attemptId, $userId, $ipAddress, $userAgent);

            if (isset($result['error']) && is_array($result['error'])) {
                [$status, $code, $message] = $result['error'];
                $errObj = ['code' => $code, 'message' => $message];
                if ($recordId > 0) {
                    if ((int)$status >= 500 || in_array((int)$status, [423, 429], true)) {
                        $this->idempotencyModel->releaseFailed($recordId);
                    } else {
                        $this->idempotencyModel->markCompleted($recordId, (int)$status, null, $errObj);
                    }
                }
                return $result;
            }

            if ($recordId > 0) {
                $this->idempotencyModel->markCompleted($recordId, 200, $result['data'] ?? null, null);
            }

            return $result;
        } catch (Throwable $e) {
            if ($recordId > 0) {
                $this->idempotencyModel->releaseFailed($recordId);
            }
            throw $e;
        }
    }
}