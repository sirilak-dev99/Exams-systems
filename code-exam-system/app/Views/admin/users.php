<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผู้ใช้และสิทธิ์';
$pageScripts = ['/js/pages/admin-users.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div id="adminUsers" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>" v-cloak>
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero stu-hero" aria-labelledby="auTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('shield', 34) ?></span>
        <div class="greet__text">
            <h1 id="auTitle">ผู้ใช้และสิทธิ์</h1>
            <p>บัญชีผู้ใช้ บทบาท และการเปิดหรือปิดการใช้งาน</p>
        </div>
        <div class="hub-hero__actions">
            <button class="btn btn--primary" type="button" @click="openForm(null, $event.currentTarget)">+ เพิ่มผู้ใช้</button>
        </div>
    </section>

    <?php /* ---------- แท็บ ---------- */ ?>
    <nav class="tabs" aria-label="ผู้ใช้และสิทธิ์">
        <a href="<?= Security::escape($appUrl) ?>/admin/users" aria-current="page">ผู้ใช้</a>
        <a href="<?= Security::escape($appUrl) ?>/admin/roles">บทบาทและสิทธิ์</a>
    </nav>

    <div v-if="error" class="alert alert--danger" role="alert"><b>{{ error }}</b></div>

    <?php /* ---------- ตัวเลขสรุป ---------- */ ?>
    <section class="card qb-stats au-stats" aria-label="สรุปจำนวนผู้ใช้">
        <template v-if="statsReady">
            <div v-for="r in roles" :key="r.id_roles" class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><ui-icon :name="roleIcons[r.name] || 'shield'" :size="24"></ui-icon></span><div><small>{{ roleLabels[r.name] || r.name }}</small><b>{{ r.user_count || 0 }}</b></div></div>
            <div v-if="offCount !== null" class="qb-stat au-stat--off"><span class="qb-stat__icon" aria-hidden="true"><ui-icon name="lock" :size="24"></ui-icon></span><div><small>ปิดใช้งาน</small><b>{{ offCount >= 200 ? '200+' : offCount }}</b></div></div>
        </template>
    </section>

    <?php /* ---------- รายการ ---------- */ ?>
    <section class="card card--flush" aria-labelledby="auListTitle">
        <h2 class="sr-only" id="auListTitle">รายชื่อผู้ใช้</h2>
        <div class="toolbar" role="search">
            <div class="field">
                <label class="field__label" for="auSearch">ค้นหา</label>
                <input class="input" id="auSearch" type="search" v-model="q" placeholder="ชื่อ อีเมล หรือรหัสนิสิต" autocomplete="off">
            </div>
            <div class="field field--sm">
                <label class="field__label" for="auRole">บทบาท</label>
                <select class="select" id="auRole" v-model="role" @change="loadUsers(false)"><option value="">ทุกบทบาท</option><option v-for="r in roles" :key="r.id_roles" :value="r.name">{{ roleLabels[r.name] || r.name }}</option></select>
            </div>
            <div class="field field--sm">
                <label class="field__label" for="auActive">สถานะ</label>
                <select class="select" id="auActive" v-model="active" @change="loadUsers(false)">
                    <option value="">ทุกสถานะ</option>
                    <option value="1">ใช้งานอยู่</option>
                    <option value="0">ปิดใช้งาน</option>
                </select>
            </div>
        </div>
        <div class="table-wrap">
            <table class="table qb-table au-table">
                <thead>
                    <tr>
                        <th scope="col">ผู้ใช้</th>
                        <th scope="col">รหัสนิสิต</th>
                        <th scope="col">บทบาท</th>
                        <th scope="col">สถานะ</th>
                        <th scope="col">สร้างเมื่อ</th>
                        <th scope="col" class="center">จัดการ</th>
                    </tr>
                </thead>
                <tbody aria-live="polite" :aria-busy="loading ? 'true' : null">
                    <tr v-if="loaded && !shown.length"><td colspan="6"><div class="empty empty--sm"><b>{{ q.trim() || role || active ? 'ไม่พบผู้ใช้ตามที่ค้นหา' : 'ยังไม่มีผู้ใช้' }}</b></div></td></tr>
                    <tr v-for="u in shown" :key="u.id_users" :class="{ 'is-muted': !u.active }">
                        <td><div class="au-user"><span class="au-avatar">{{ initials(u.display_name) }}</span><div><b class="block">{{ u.display_name }}</b><small class="muted">{{ u.email }}</small></div></div></td>
                        <td class="code nowrap">{{ u.student_code || '—' }}</td>
                        <td><div class="au-pills"><span v-for="r in u.roles || []" :key="r.id_roles || r.name" class="au-pill" :class="'au-pill--' + r.name">{{ roleLabels[r.name] || r.name }}</span><span v-if="!(u.roles || []).length" class="muted">ไม่มีบทบาท</span></div></td>
                        <td><span class="badge" :class="u.active ? 'badge--active' : 'badge--archived'">{{ u.active ? 'ใช้งานอยู่' : 'ปิดใช้งาน' }}</span></td>
                        <td class="nowrap">{{ dateText(u.created_at) }}</td>
                        <td class="center nowrap">
                            <button class="btn btn--secondary btn--sm" type="button" :aria-label="'แก้ไข ' + u.display_name" @click="openForm(u, $event.currentTarget)">แก้ไข</button>
                            <button v-if="!isMe(u)" class="au-toggle" :class="{ 'is-off': !u.active }" type="button" :disabled="toggling === u.id_users" :aria-label="(u.active ? 'ปิดใช้งานบัญชี ' : 'เปิดใช้งานบัญชี ') + u.display_name" @click="toggle(u)">{{ u.active ? 'ปิดใช้งาน' : 'เปิดใช้งาน' }}</button>
                            <span v-else class="au-me">บัญชีของคุณ</span>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
        <div class="ex-foot">
            <span>{{ shown.length ? 'แสดง ' + shown.length + ' คน' + (hasMore ? ' · ยังมีอีก' : '') : '' }}</span>
            <button v-if="hasMore" class="btn btn--secondary btn--sm" type="button" :disabled="loading" @click="loadUsers(true)">แสดงเพิ่ม</button>
        </div>
    </section>

    <?php /* ---------- ฟอร์มผู้ใช้ ---------- */ ?>
    <div class="modal" ref="modal" role="dialog" aria-modal="true" aria-labelledby="auModalTitle">
        <form class="modal__box" novalidate @submit.prevent="save">
            <div class="modal__head">
                <div class="grow">
                    <h2 id="auModalTitle">{{ form.user ? 'แก้ไขผู้ใช้' : 'เพิ่มผู้ใช้' }}</h2>
                    <p class="muted">{{ form.user ? form.user.email : 'สร้างบัญชีและกำหนดบทบาทในระบบ' }}</p>
                </div>
                <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
            </div>
            <div v-if="form.error" class="alert alert--danger" role="alert"><b>{{ form.error }}</b></div>
            <div class="form-grid">
                <div class="field span-2">
                    <label class="field__label" for="fName">ชื่อ–นามสกุล<span class="req">*</span></label>
                    <input class="input" id="fName" ref="fName" v-model="form.name" maxlength="100" autocomplete="off" aria-describedby="fNameError" :aria-invalid="errs.fName ? 'true' : null">
                    <span v-if="errs.fName" class="field__error" id="fNameError">{{ errs.fName }}</span>
                </div>
                <div class="field">
                    <label class="field__label" for="fEmail">อีเมล<span class="req">*</span></label>
                    <input class="input" id="fEmail" ref="fEmail" v-model="form.email" type="email" maxlength="254" autocomplete="off" placeholder="name@go.buu.ac.th" aria-describedby="fEmailError" :aria-invalid="errs.fEmail ? 'true' : null">
                    <span v-if="errs.fEmail" class="field__error" id="fEmailError">{{ errs.fEmail }}</span>
                </div>
                <div class="field">
                    <label class="field__label" for="fCode">รหัสนิสิต</label>
                    <input class="input" id="fCode" ref="fCode" v-model="form.code" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="ตัวเลข 8 หลัก" aria-describedby="fCodeHint fCodeError" :aria-invalid="errs.fCode ? 'true' : null">
                    <small class="field__hint" id="fCodeHint">เว้นว่างสำหรับอาจารย์และเจ้าหน้าที่</small>
                    <span v-if="errs.fCode" class="field__error" id="fCodeError">{{ errs.fCode }}</span>
                </div>
                <div class="field span-2">
                    <label class="field__label" for="fPass">รหัสผ่าน<span v-if="!form.user" class="req">*</span></label>
                    <input class="input" id="fPass" ref="fPass" v-model="form.pass" type="password" autocomplete="new-password" aria-describedby="fPassHint fPassError" :aria-invalid="errs.fPass ? 'true' : null">
                    <small class="field__hint" id="fPassHint">{{ form.user ? 'เว้นว่างถ้าไม่เปลี่ยนรหัสผ่าน · ถ้าเปลี่ยนต้องมีอย่างน้อย 6 ตัวอักษร' : 'อย่างน้อย 6 ตัวอักษร' }}</small>
                    <span v-if="errs.fPass" class="field__error" id="fPassError">{{ errs.fPass }}</span>
                </div>
            </div>
            <fieldset class="au-roles" aria-describedby="fRolesError">
                <legend class="field__label">บทบาท<span class="req">*</span></legend>
                <div class="au-roles__list" ref="fRoles">
                    <label v-for="r in roles" :key="r.id_roles" class="check au-role"><input type="checkbox" :value="Number(r.id_roles)" v-model="form.roleIds" :disabled="formIsMe && r.name === 'admin'"><span><b>{{ roleLabels[r.name] || r.name }}</b><small>{{ roleHints[r.name] || '' }}</small></span></label>
                </div>
                <span v-if="errs.fRoles" class="field__error" id="fRolesError">{{ errs.fRoles }}</span>
            </fieldset>
            <label class="check au-active">
                <input type="checkbox" v-model="form.active" :disabled="formIsMe">
                <span><b>เปิดใช้งานบัญชี</b><small>ปิดไว้ ผู้ใช้จะเข้าสู่ระบบไม่ได้ แต่ข้อมูลเดิมยังอยู่</small></span>
            </label>
            <div class="modal__foot au-foot">
                <button v-if="form.user && !formIsMe" class="btn btn--danger-outline" type="button" :disabled="form.busy" @click="remove">ลบผู้ใช้</button>
                <span class="grow"></span>
                <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
                <button class="btn btn--primary" type="submit" :disabled="form.busy" :aria-busy="form.busy ? 'true' : null">บันทึก</button>
            </div>
        </form>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
