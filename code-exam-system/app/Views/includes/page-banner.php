<?php
// ---------- แบนเนอร์หัวหน้า: id, icon, title, text, actions (HTML ที่ escape แล้ว) ----------
$banner = array_merge(['id' => 'pageTitle', 'icon' => 'home', 'title' => '', 'text' => '', 'actions' => ''], $banner ?? []);
?>
<section class="greet hub-hero" aria-labelledby="<?= Security::escape($banner['id']) ?>">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="dash-hero__icon" aria-hidden="true"><?= ui_icon($banner['icon'], 64) ?></span>
    <div class="greet__text">
        <h1 id="<?= Security::escape($banner['id']) ?>"><?= Security::escape($banner['title']) ?></h1>
        <?php if ($banner['text'] !== ''): ?><p><?= Security::escape($banner['text']) ?></p><?php endif; ?>
    </div>
    <?php if ($banner['actions'] !== ''): ?>
        <div class="hub-hero__actions"><?= $banner['actions'] ?></div>
    <?php endif; ?>
</section>
<?php unset($banner); ?>
