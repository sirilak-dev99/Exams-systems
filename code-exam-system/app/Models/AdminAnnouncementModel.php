<?php

declare(strict_types=1);

final class AdminAnnouncementModel
{
    private PDO $db;

    public const ALLOWED_TARGET_ROLES = ['student', 'teacher', 'academic_staff', 'all', 'admin'];

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * GET /api/admin/announcements
     * ดึงรายการประกาศทั้งหมดทุก target_role พร้อมค้นหาและไฟล์แนบ
     */
    public function listAll(?string $targetRole = null, ?string $search = null, int $limit = 50, int $offset = 0): array
    {
        $safeLimit  = max(1, min(200, $limit));
        $safeOffset = max(0, $offset);

        $sql = "
            SELECT
                an.id_announcements,
                an.title,
                an.content,
                an.target_role,
                an.created_by,
                an.created_at,
                u.display_name AS author_name,
                u.email AS author_email
            FROM announcements an
            LEFT JOIN users u ON u.id_users = an.created_by
            WHERE 1 = 1
        ";

        $params = [];

        if ($targetRole !== null && $targetRole !== '') {
            if ($targetRole === 'all') {
                $sql .= " AND (an.target_role = 'all' OR an.target_role IS NULL)";
            } else {
                $sql .= " AND an.target_role = :target_role";
                $params[':target_role'] = $targetRole;
            }
        }

        if ($search !== null && $search !== '') {
            $sql .= " AND (an.title LIKE :q_title OR an.content LIKE :q_content)";
            $like = '%' . $search . '%';
            $params[':q_title']   = $like;
            $params[':q_content'] = $like;
        }

        $sql .= " ORDER BY an.created_at DESC, an.id_announcements DESC LIMIT {$safeLimit} OFFSET {$safeOffset}";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        if ($rows === []) {
            return [];
        }

        $ids    = array_map(static fn(array $r): int => (int)$r['id_announcements'], $rows);
        $attMap = $this->getAttachmentsByAnnouncementIds($ids);

        $result = [];
        foreach ($rows as $r) {
            $aid = (int)$r['id_announcements'];
            $result[] = [
                'id_announcements' => $aid,
                'title'            => $r['title'],
                'content'          => $r['content'],
                'target_role'      => $r['target_role'] ?? 'all',
                'created_by'       => (int)$r['created_by'],
                'author_name'      => $r['author_name'],
                'author_email'     => $r['author_email'],
                'created_at'       => $r['created_at'],
                'attachments'      => $attMap[$aid] ?? [],
            ];
        }

        return $result;
    }

    /**
     * GET /api/admin/announcements/{id}
     */
    public function findById(int $announcementId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT
                an.id_announcements,
                an.title,
                an.content,
                an.target_role,
                an.created_by,
                an.created_at,
                u.display_name AS author_name,
                u.email AS author_email
            FROM announcements an
            LEFT JOIN users u ON u.id_users = an.created_by
            WHERE an.id_announcements = :id
            LIMIT 1
        ");
        $stmt->execute([':id' => $announcementId]);
        $r = $stmt->fetch();

        if (!$r) {
            return null;
        }

        $attMap = $this->getAttachmentsByAnnouncementIds([$announcementId]);

        return [
            'id_announcements' => (int)$r['id_announcements'],
            'title'            => $r['title'],
            'content'          => $r['content'],
            'target_role'      => $r['target_role'] ?? 'all',
            'created_by'       => (int)$r['created_by'],
            'author_name'      => $r['author_name'],
            'author_email'     => $r['author_email'],
            'created_at'       => $r['created_at'],
            'attachments'      => $attMap[$announcementId] ?? [],
        ];
    }

    /**
     * POST /api/admin/announcements
     * สร้างข่าวประกาศใหม่พร้อมไฟล์แนบ
     */
    public function createAnnouncement(array $data, array $attachments): int
    {
        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("
                INSERT INTO announcements (
                    title, content, target_role, created_by, created_at
                ) VALUES (
                    :title, :content, :target_role, :created_by, NOW()
                )
            ");
            $stmt->execute([
                ':title'       => $data['title'],
                ':content'     => $data['content'],
                ':target_role' => $data['target_role'],
                ':created_by'  => $data['created_by'],
            ]);

            $announcementId = (int)$this->db->lastInsertId();

            if ($attachments !== []) {
                $this->replaceAttachments($announcementId, $attachments);
            }

            $this->db->commit();
            return $announcementId;
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * POST /api/admin/announcements/{id}
     * แก้ไขข่าวประกาศและซิงก์ไฟล์แนบ (หากส่ง attachments มา) พร้อมล็อกแถว FOR UPDATE
     */
    public function updateAnnouncement(int $announcementId, array $data, ?array $attachments): array
    {
        $this->db->beginTransaction();
        try {
            $stmtLock = $this->db->prepare("
                SELECT id_announcements
                FROM announcements
                WHERE id_announcements = :id
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLock->execute([':id' => $announcementId]);
            if (!$stmtLock->fetchColumn()) {
                $this->db->rollBack();
                return ['error' => [404, 'ANNOUNCEMENT_NOT_FOUND', 'ไม่พบข้อมูลข่าวประกาศที่ระบุ']];
            }

            $this->db->prepare("
                UPDATE announcements
                SET title = :title,
                    content = :content,
                    target_role = :target_role
                WHERE id_announcements = :id
            ")->execute([
                ':title'       => $data['title'],
                ':content'     => $data['content'],
                ':target_role' => $data['target_role'],
                ':id'          => $announcementId,
            ]);

            if ($attachments !== null) {
                $this->replaceAttachments($announcementId, $attachments);
            }

            $this->db->commit();

            return ['data' => ['announcement' => $this->findById($announcementId)]];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * POST /api/admin/announcements/{id}/delete
     * ลบข่าวประกาศ (announcement_attachments ลบตามผ่าน ON DELETE CASCADE)
     */
    public function deleteAnnouncement(int $announcementId): array
    {
        $this->db->beginTransaction();
        try {
            $stmtLock = $this->db->prepare("
                SELECT id_announcements
                FROM announcements
                WHERE id_announcements = :id
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLock->execute([':id' => $announcementId]);
            if (!$stmtLock->fetchColumn()) {
                $this->db->rollBack();
                return ['error' => [404, 'ANNOUNCEMENT_NOT_FOUND', 'ไม่พบข้อมูลข่าวประกาศที่ระบุ']];
            }

            $this->db->prepare("DELETE FROM announcements WHERE id_announcements = :id")
                ->execute([':id' => $announcementId]);

            $this->db->commit();

            return ['data' => ['deleted_id' => $announcementId]];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    private function replaceAttachments(int $announcementId, array $attachments): void
    {
        $this->db->prepare("DELETE FROM announcement_attachments WHERE announcements_id = :id")
            ->execute([':id' => $announcementId]);

        if ($attachments === []) {
            return;
        }

        $stmtIns = $this->db->prepare("
            INSERT INTO announcement_attachments (announcements_id, file_name, file_url)
            VALUES (:aid, :file_name, :file_url)
        ");

        foreach ($attachments as $att) {
            $stmtIns->execute([
                ':aid'       => $announcementId,
                ':file_name' => $att['file_name'],
                ':file_url'  => $att['file_url'],
            ]);
        }
    }

    private function getAttachmentsByAnnouncementIds(array $announcementIds): array
    {
        if ($announcementIds === []) {
            return [];
        }

        $ph = implode(',', array_fill(0, count($announcementIds), '?'));
        $stmt = $this->db->prepare("
            SELECT
                id_announcement_attachments,
                announcements_id,
                file_name,
                file_url
            FROM announcement_attachments
            WHERE announcements_id IN ({$ph})
            ORDER BY id_announcement_attachments ASC
        ");
        $stmt->execute($announcementIds);

        $map = [];
        foreach ($stmt->fetchAll() as $row) {
            $aid = (int)$row['announcements_id'];
            $map[$aid][] = [
                'id_announcement_attachments' => (int)$row['id_announcement_attachments'],
                'file_name'                   => $row['file_name'],
                'file_url'                    => $row['file_url'],
            ];
        }

        return $map;
    }
}