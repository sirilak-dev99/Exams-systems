(function () {
    'use strict';

    var input = document.getElementById('topSearchInput');
    var list = document.getElementById('topSearchList');
    if (!window.Api || !input || !list) {
        return;
    }

    // ---------- หน้าย่อยที่ไม่อยู่ในเมนู: [ชื่อ, path, สิทธิ์, คำค้นเพิ่ม] ----------
    var extras = [
        ['เพิ่มข้อสอบในคลัง', '/questions/create', 'question.manage', 'สร้างข้อสอบ เขียนข้อใหม่'],
        ['นำเข้าข้อสอบจากไฟล์', '/import/questions', 'question.manage', 'import excel'],
        ['สถานการณ์ข้อสอบ', '/questions?scenarios=1', 'question.manage', 'scenario โจทย์สถานการณ์'],
        ['สร้างชุดสอบ', '/exams/create', 'exam.manage', 'ชุดสอบใหม่'],
        ['รายวิชาที่สอน', '/courses/mine', 'course.view', 'วิชาของฉัน'],
        ['ภาคการศึกษา', '/academic-terms', 'program.manage', 'เทอม ปีการศึกษา'],
        ['กลุ่มวิชา', '/course-groups', 'program.manage', 'หมวดวิชา'],
        ['เปิดสอนและกลุ่มเรียน', '/course-offerings', 'course.manage', 'section ผู้สอน'],
        ['นำเข้ารายวิชา', '/import/courses', 'course.manage', 'import excel'],
        ['นำเข้ารายชื่อนิสิต', '/import/students', 'user.manage', 'import excel'],
        ['บทบาทและสิทธิ์', '/admin/roles', 'user.manage', 'role permission'],
        ['โปรไฟล์ของฉัน', '/?view=profile', '', 'บัญชี รหัสผ่าน']
    ];

    // ---------- รวมรายการ ----------
    var items = [];
    var seen = {};
    function add(label, href, keys) {
        var path = href.replace(Api.url(''), '') || '/';
        if (seen[path]) {
            return;
        }
        seen[path] = true;
        items.push({ label: label, href: href, text: (label + ' ' + (keys || '')).toLowerCase() });
    }
    document.querySelectorAll('#sideNav a.nav__link').forEach(function (a) {
        add(a.textContent.trim(), a.getAttribute('href'));
    });
    document.querySelectorAll('.profile__menu a.profile__item').forEach(function (a) {
        add(a.textContent.trim(), a.getAttribute('href'));
    });
    var student = Api.can('attempt.take') && !Api.can('exam.manage');
    extras.forEach(function (x) {
        if ((x[2] ? Api.can(x[2]) : !student) && !(student && x[1] === '/?view=profile')) {
            add(x[0], Api.url(x[1]), x[3]);
        }
    });

    // ---------- แสดงผล ----------
    var active = -1;
    var shown = [];

    function close() {
        list.hidden = true;
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
        active = -1;
    }

    function mark(i) {
        active = i;
        Array.prototype.forEach.call(list.children, function (li, k) {
            li.setAttribute('aria-selected', k === i ? 'true' : 'false');
        });
        if (i >= 0 && list.children[i]) {
            input.setAttribute('aria-activedescendant', list.children[i].id);
            list.children[i].scrollIntoView({ block: 'nearest' });
        }
    }

    function render() {
        var q = input.value.trim().toLowerCase();
        list.textContent = '';
        if (!q) {
            close();
            return;
        }
        var words = q.split(/\s+/);
        shown = items.filter(function (it) {
            return words.every(function (w) { return it.text.indexOf(w) !== -1; });
        }).slice(0, 8);
        if (!shown.length) {
            var none = document.createElement('li');
            none.className = 'top-search__none';
            none.textContent = 'ไม่พบเมนูที่ตรงกับ "' + input.value.trim() + '"';
            list.appendChild(none);
        }
        shown.forEach(function (it, i) {
            var li = document.createElement('li');
            li.id = 'topSearchOpt' + i;
            li.setAttribute('role', 'option');
            var a = document.createElement('a');
            a.href = it.href;
            a.tabIndex = -1;
            a.textContent = it.label;
            li.appendChild(a);
            list.appendChild(li);
        });
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        mark(shown.length ? 0 : -1);
    }

    input.addEventListener('input', render);
    input.addEventListener('focus', render);
    input.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (!shown.length) {
                return;
            }
            e.preventDefault();
            var n = shown.length;
            mark(((active < 0 ? -1 : active) + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
        } else if (e.key === 'Enter') {
            if (active >= 0 && shown[active]) {
                e.preventDefault();
                location.href = shown[active].href;
            }
        } else if (e.key === 'Escape') {
            if (!list.hidden) {
                e.preventDefault();
                close();
            } else {
                input.value = '';
            }
        }
    });
    document.addEventListener('click', function (e) {
        if (!e.target.closest('#topSearch')) {
            close();
        }
    });

    // ---------- แท็บหลักสูตรและรายวิชา: แถบเลื่อนจากแท็บเดิมไปแท็บใหม่ ----------
    var catTabs = document.querySelector('.cat-tabs');
    if (catTabs) {
        var tabLinks = Array.prototype.slice.call(catTabs.querySelectorAll('a'));
        var curTab = tabLinks.filter(function (x) { return x.getAttribute('aria-current') === 'page'; })[0];
        var curIdx = tabLinks.indexOf(curTab);
        var fromIdx = -1;
        try {
            fromIdx = parseInt(sessionStorage.getItem('catTabFrom') || '-1', 10);
            sessionStorage.removeItem('catTabFrom');
        } catch (err) {
            fromIdx = -1;
        }
        catTabs.addEventListener('click', function (e) {
            var link = e.target.closest('a');
            if (link && link !== curTab && curIdx >= 0) {
                try { sessionStorage.setItem('catTabFrom', String(curIdx)); } catch (err) { }
            }
        });
        if (curTab && curTab.parentNode.scrollWidth > curTab.parentNode.clientWidth) {
            catTabs.scrollLeft = curTab.offsetLeft - (catTabs.clientWidth - curTab.offsetWidth) / 2;
        }
        if (curTab) {
            var ink = document.createElement('span');
            ink.className = 'cv-tabs__ink is-instant';
            ink.setAttribute('aria-hidden', 'true');
            catTabs.insertBefore(ink, catTabs.firstChild);
            var place = function (link) {
                ink.style.width = link.offsetWidth + 'px';
                ink.style.transform = 'translateX(' + link.offsetLeft + 'px)';
            };
            var moved = fromIdx >= 0 && fromIdx !== curIdx && tabLinks[fromIdx];
            place(moved ? tabLinks[fromIdx] : curTab);
            void ink.offsetWidth;
            ink.classList.add('is-ready');
            requestAnimationFrame(function () {
                ink.classList.remove('is-instant');
                place(curTab);
            });
            window.addEventListener('resize', function () {
                ink.classList.add('is-instant');
                place(curTab);
                requestAnimationFrame(function () { ink.classList.remove('is-instant'); });
            });
            if (moved) {
                var dir = fromIdx < curIdx ? 'cv-enter-next' : 'cv-enter-prev';
                var node = catTabs.closest('.cat-tabbar').nextElementSibling;
                while (node) {
                    if (node.tagName !== 'SCRIPT' && !node.classList.contains('modal')) {
                        node.classList.add(dir);
                    }
                    node = node.nextElementSibling;
                }
                var hero = document.querySelector('.cat-hero, .at-now');
                if (hero) {
                    hero.classList.add('cat-fade');
                }
            }
        }
    }

    // ---------- ปิดกล่องแจ้งเตือนเมื่อคลิกข้างนอก ----------
    document.addEventListener('click', function (e) {
        document.querySelectorAll('details.top-bell[open]').forEach(function (d) {
            if (!d.contains(e.target)) {
                d.open = false;
            }
        });
    });
})();
