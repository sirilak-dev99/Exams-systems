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
}