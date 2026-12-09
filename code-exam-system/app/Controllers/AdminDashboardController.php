<?php

declare(strict_types=1);

final class AdminDashboardController extends Controller
{
    private AdminDashboardModel $model;

    public function __construct()
    {
        $this->model = new AdminDashboardModel();
    }

    // GET /api/admin/dashboard/overview
    public function overview(): void
    {
        Security::requirePermission('program.manage');

        $data = $this->model->getOverview();
        $this->json(200, $data, null);
    }

    // GET /api/admin/dashboard/question-bank-summary
    public function questionBankSummary(): void
    {
        Security::requireLogin();
        if (!Security::hasAnyPermission(['program.manage', 'course.manage', 'user.manage'])) {
            $this->json(403, null, [
                'code'    => 'FORBIDDEN',
                'message' => 'บัญชีของคุณไม่ได้รับอนุญาตให้ดูรายงานสรุปคลังข้อสอบ',
            ]);
            return;
        }

        $data = $this->model->getQuestionBankSummary();
        $this->json(200, $data, null);
    }
}