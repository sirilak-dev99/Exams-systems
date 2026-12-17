(function () {
    'use strict';

    var list = document.getElementById('snList');
    if (!window.Stu || !list) {
        return;
    }
    var S = window.Stu;
    var el = S.el;
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var NEW_DAYS = 7;
    var audience = { student: 'สำหรับนิสิต', teacher: 'สำหรับอาจารย์', admin: 'สำหรับผู้ดูแลระบบ' };

    // ---------- โหลดข้อมูล ----------
    function load() {
        S.loading(list, 3);
        S.load('/announcements').then(function (r) {
            S.done(list);
            if (r.state === 'error') {
                S.failed(list, r.error, load);
                return;
            }
            var items = (r.data.announcements || []).slice().sort(function (a, b) {
                return (S.parseSql(b.created_at) || 0) - (S.parseSql(a.created_at) || 0);
            });
            if (!items.length) {
                S.empty(list, { icon: 'news', title: 'ยังไม่มีประกาศ', text: 'ข่าวและประกาศจากคณะจะแสดงที่นี่' });
                return;
            }
            news = items;
            renderStats();
            document.getElementById('snBar').hidden = items.length < 4;
            renderList();
            openFromHash();
        });
    }

    // ---------- สรุปและค้นหา ----------
    var news = [];

    function stat(id, text) {
        document.getElementById(id).textContent = text;
    }

    function renderStats() {
        var now = new Date();
        var fresh = news.filter(function (a) { var d = S.parseSql(a.created_at); return d && now - d < NEW_DAYS * 86400000; }).length;
        var withFiles = news.filter(function (a) { return (a.attachments || []).some(function (f) { return f.file_url; }); }).length;
        var last = news[0];
        stat('snAll', news.length + ' เรื่อง');
        stat('snNew', fresh + ' เรื่อง');
        stat('snNewSub', fresh ? 'มีประกาศใหม่ที่ยังไม่ควรพลาด' : 'ไม่มีประกาศใหม่ในสัปดาห์นี้');
        stat('snFiles', withFiles + ' เรื่อง');
        stat('snFilesSub', withFiles ? 'กดชื่อไฟล์เพื่อเปิดดู' : 'ยังไม่มีประกาศที่แนบไฟล์');
        stat('snLast', last ? S.dateText(last.created_at, { year: false }) : '—');
        stat('snLastSub', last && last.created_by_name ? 'โดย ' + last.created_by_name : '');
        document.getElementById('snStats').hidden = false;
    }

    function renderList() {
        var q = document.getElementById('snSearch').value.trim().toLowerCase();
        var shown = news.filter(function (a) { return !q || (a.title + ' ' + (a.content || '')).toLowerCase().indexOf(q) !== -1; });
        var count = document.getElementById('snCount');
        count.textContent = shown.length === news.length ? news.length + ' เรื่อง' : 'พบ ' + shown.length + ' จาก ' + news.length;
        count.hidden = false;
        list.textContent = '';
        if (!shown.length) {
            S.empty(list, { small: true, icon: 'search', title: 'ไม่พบประกาศที่ค้นหา', text: 'ลองใช้คำค้นอื่น' });
            return;
        }
        var now = new Date();
        shown.forEach(function (a) { list.appendChild(card(a, now)); });
    }

    document.getElementById('snSearch').addEventListener('input', renderList);

    // ---------- ประกาศ ----------
    function card(a, now) {
        var d = S.parseSql(a.created_at);
        var art = el('article', 'stu-news sn-row');
        art.id = 'news-' + a.id_announcements;
        var date = el('div', 'stu-news__date');
        date.setAttribute('aria-hidden', 'true');
        date.appendChild(el('b', '', d ? String(d.getDate()) : '—'));
        date.appendChild(el('span', '', d ? months[d.getMonth()] + ' ' + String(d.getFullYear() + 543).slice(-2) : ''));
        art.appendChild(date);

        var body = el('div', 'stu-news__body');
        var top = el('div', 'stu-exam__top');
        if (d && now - d < NEW_DAYS * 86400000) {
            top.appendChild(el('span', 'stu-pill stu-pill--open', 'ใหม่'));
        }
        top.appendChild(el('span', 'stu-pill', audience[a.target_role] || 'ทุกคน'));
        body.appendChild(top);
        body.appendChild(el('h2', 'stu-news__title', a.title));
        body.appendChild(el('p', 'stu-news__by', [a.created_by_name, S.dateText(a.created_at, { day: true })].filter(Boolean).join(' · ')));

        var content = el('p', 'stu-news__content is-clamped', a.content || '');
        content.id = 'news-body-' + a.id_announcements;
        body.appendChild(content);

        var files = (a.attachments || []).filter(function (f) { return f.file_url; });
        if (files.length) {
            var fl = el('ul', 'stu-news__files');
            files.forEach(function (f) {
                var li = el('li');
                var link = el('a', '', f.file_name || 'ไฟล์แนบ');
                link.href = /^https?:\/\//.test(f.file_url) ? f.file_url : Api.url(f.file_url);
                link.target = '_blank';
                link.rel = 'noopener';
                link.insertBefore(S.icon('file', 18), link.firstChild);
                li.appendChild(link);
                fl.appendChild(li);
            });
            body.appendChild(fl);
        }

        if (String(a.content || '').length > 160 || String(a.content || '').indexOf('\n') !== -1) {
            var more = el('button', 'stu-link stu-news__more', 'อ่านต่อ');
            more.type = 'button';
            more.setAttribute('aria-expanded', 'false');
            more.setAttribute('aria-controls', content.id);
            more.addEventListener('click', function () {
                var open = content.classList.toggle('is-clamped') === false;
                more.textContent = open ? 'ย่อ' : 'อ่านต่อ';
                more.setAttribute('aria-expanded', String(open));
            });
            content.after(more);
        } else {
            content.classList.remove('is-clamped');
        }
        art.appendChild(body);
        return art;
    }

    function openFromHash() {
        var m = /^#news-(\d+)$/.exec(window.location.hash);
        var target = m && document.getElementById('news-' + m[1]);
        if (!target) {
            return;
        }
        var more = target.querySelector('.stu-news__more');
        if (more && more.getAttribute('aria-expanded') === 'false') {
            more.click();
        }
        target.classList.add('is-target');
        target.scrollIntoView({ block: 'start' });
    }

    load();
})();
