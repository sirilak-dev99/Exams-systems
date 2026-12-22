<?php
// ---------- ย้ายเส้นทางในหน้าขึ้นแถบบน ----------
if (($layout ?? 'default') === 'app' && isset($crumbDefault) && ob_get_level() > 0) {
    $pageHtml = (string)ob_get_clean();
    if (preg_match('~<nav class="qf-trail"([^>]*)>(.*?)</nav>~s', $pageHtml, $trail)) {
        $trailId = preg_match('~\sid="([^"]+)"~', $trail[1], $idMatch) ? ' id="' . $idMatch[1] . '"' : '';
        $parts = array_values(array_filter(array_map('trim', explode('›', $trail[2])), 'strlen'));
        $items = '<li><a class="crumbs__home" href="' . Security::escape($appUrl) . '/">หน้าหลัก</a></li>';
        foreach ($parts as $i => $part) {
            $part = preg_replace('~(^|>)\s*←\s*~u', '$1', $part);
            $items .= '<li' . ($i === count($parts) - 1 ? ' aria-current="page"' : '') . '>' . $part . '</li>';
        }
        $pageHtml = str_replace($trail[0], '', $pageHtml);
        $pageHtml = str_replace($crumbDefault, '<ol class="crumbs__list" data-crumbs' . $trailId . '>' . $items . '</ol>', $pageHtml);
    }
    echo $pageHtml;
}
?>
<?php if (($layout ?? 'default') === 'app'): ?>
        <?php /* ---------- ปิดเนื้อหา ---------- */ ?>
        </main>

        <?php /* ---------- ส่วนท้าย ---------- */ ?>
        <footer class="app-footer">ระบบคลังข้อสอบ · คณะพยาบาลศาสตร์ มหาวิทยาลัยบูรพา</footer>
    </div>
</div>
<?php elseif ($layout === 'auth'): ?>
<?php /* ---------- ปิดเนื้อหา ---------- */ ?>
</main>
<?php else: ?>
<?php /* ---------- ปิดเนื้อหา ---------- */ ?>
</main>

<?php /* ---------- ส่วนท้าย ---------- */ ?>
<footer class="site-footer">ระบบสอบกลางคณะ · คณะพยาบาลศาสตร์</footer>
<?php endif; ?>
</body>
</html>
