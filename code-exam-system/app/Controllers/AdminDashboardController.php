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
        Security::requireLogin();
        Security::requirePermission('course.manage');
        Security::requirePermission('report.view');

        $data = $this->model->getOverview();

        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        http_response_code(200);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'data'  => $data,
            'error' => null,
        ], JSON_UNESCAPED_UNICODE);
    }
}