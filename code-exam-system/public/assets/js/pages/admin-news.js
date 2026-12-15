(function () {
    'use strict';

    var root = document.getElementById('adminNews');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var targetLabels = { all: 'ทุกคน', student: 'นิสิต', teacher: 'อาจารย์', academic_staff: 'เจ้าหน้าที่วิชาการ', admin: 'ผู้ดูแลระบบ' };
    var tabs = [['', 'ทั้งหมด'], ['all', 'ทุกคน'], ['student', 'นิสิต'], ['teacher', 'อาจารย์'], ['academic_staff', 'เจ้าหน้าที่วิชาการ'], ['admin', 'ผู้ดูแลระบบ']];
    var days = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var fileIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>';

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function el(tag, className, text) {
        var n = document.createElement(tag);
        if (className) {
            n.className = className;
        }
        if (text !== undefined && text !== null) {
            n.textContent = text;
        }
        return n;
    }

    function setAlert(id, text) {
        var box = $(id);
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function parseSql(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function fileHref(url) {
        return /^https?:\/\//i.test(url) ? url : Api.url(url);
    }

    function validUrl(url) {
        if (url.charAt(0) === '/') {
            return url.charAt(1) !== '/' && url.indexOf('..') === -1;
        }
        return /^https?:\/\/[^\s]+$/i.test(url);
    }

    // ---------- สถานะ ----------
    var items = [];
    var target = '';
    var editing = null;
    var searchTimer = null;

    // ---------- สิทธิ์ ----------
    if (root.dataset.manage !== '1') {
        $('anNew').hidden = true;
        $('anTools').hidden = true;
        var note = el('div', 'empty');
        note.appendChild(el('b', '', 'บัญชีนี้ยังจัดการข่าวไม่ได้'));
        note.appendChild(el('span', '', 'การสร้างและแก้ไขข่าวทำได้เฉพาะผู้ดูแลระบบและเจ้าหน้าที่ฝ่ายวิชาการ'));
        $('anList').appendChild(note);
        return;
    }

    // ---------- โหลดข้อมูล ----------
    function load() {
        var p = new URLSearchParams();
        if (target) {
            p.set('target_role', target);
        }
        if ($('anSearch').value.trim()) {
            p.set('q', $('anSearch').value.trim());
        }
        p.set('limit', '100');
        var list = $('anList');
        list.setAttribute('aria-busy', 'true');
        Api.get('/api/admin/announcements?' + p.toString()).then(function (res) {
            list.removeAttribute('aria-busy');
            if (!res.ok) {
                setAlert('anError', res.error.message);
                return;
            }
            setAlert('anError', '');
            items = (res.data.announcements || []).slice().sort(function (a, b) {
                return (parseSql(b.created_at) || 0) - (parseSql(a.created_at) || 0);
            });
            render();
        });
    }

    function renderTabs() {
        var box = $('anTabs');
        box.textContent = '';
        tabs.forEach(function (t) {
            var b = el('button', 'stu-tab' + (t[0] === target ? ' is-on' : ''), t[1]);
            b.type = 'button';
            b.dataset.target = t[0];
            b.setAttribute('aria-pressed', String(t[0] === target));
            box.appendChild(b);
        });
    }

    $('anTabs').addEventListener('click', function (e) {
        var b = e.target.closest('[data-target]');
        if (b) {
            target = b.dataset.target;
            renderTabs();
            load();
        }
    });

    $('anSearch').addEventListener('input', function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(load, 300);
    });

    // ---------- รายการ ----------
    function render() {
        var list = $('anList');
        list.textContent = '';
        if (!items.length) {
            var e = el('div', 'empty');
            e.appendChild(el('b', '', target || $('anSearch').value.trim() ? 'ไม่พบข่าวตามที่เลือก' : 'ยังไม่มีข่าวประชาสัมพันธ์'));
            e.appendChild(el('span', '', 'กด "สร้างข่าว" เพื่อเผยแพร่ข่าวแรก'));
            list.appendChild(e);
            return;
        }
        items.forEach(function (a) {
            var d = parseSql(a.created_at);
            var art = el('article', 'card stu-news an-item');
            var date = el('div', 'stu-news__date');
            date.setAttribute('aria-hidden', 'true');
            date.appendChild(el('b', '', d ? String(d.getDate()) : '—'));
            date.appendChild(el('span', '', d ? months[d.getMonth()] + ' ' + String(d.getFullYear() + 543).slice(-2) : ''));
            art.appendChild(date);
            var body = el('div', 'stu-news__body');
            var top = el('div', 'stu-exam__top');
            top.appendChild(el('span', 'stu-pill an-pill--' + (a.target_role || 'all'), 'ส่งถึง ' + (targetLabels[a.target_role] || 'ทุกคน')));
            body.appendChild(top);
            body.appendChild(el('h2', 'stu-news__title', a.title));
            body.appendChild(el('p', 'stu-news__by', [a.author_name, d ? days[d.getDay()] + ' ' + d.getDate() + ' ' + months[d.getMonth()] + ' ' + (d.getFullYear() + 543) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' น.' : ''].filter(Boolean).join(' · ')));
            body.appendChild(el('p', 'stu-news__content is-clamped', a.content || ''));
            var files = (a.attachments || []).filter(function (f) { return f.file_url; });
            if (files.length) {
                var fl = el('ul', 'stu-news__files');
                files.forEach(function (f) {
                    var li = el('li');
                    var link = el('a', '', f.file_name || 'ไฟล์แนบ');
                    link.href = fileHref(f.file_url);
                    link.target = '_blank';
                    link.rel = 'noopener';
                    link.insertAdjacentHTML('afterbegin', fileIcon);
                    li.appendChild(link);
                    fl.appendChild(li);
                });
                body.appendChild(fl);
            }
            art.appendChild(body);
            var act = el('div', 'an-item__actions');
            var edit = el('button', 'btn btn--secondary btn--sm', 'แก้ไข');
            edit.type = 'button';
            edit.dataset.edit = a.id_announcements;
            edit.setAttribute('aria-label', 'แก้ไขข่าว ' + a.title);
            act.appendChild(edit);
            art.appendChild(act);
            list.appendChild(art);
        });
    }

    $('anList').addEventListener('click', function (e) {
        var b = e.target.closest('[data-edit]');
        if (b) {
            openForm(items.filter(function (a) { return String(a.id_announcements) === b.dataset.edit; })[0], b);
        }
    });

    // ---------- ฟอร์ม ----------
    var form = $('anForm');
    var dialog = UI.modal($('anModal'));

    function fieldError(id, text) {
        var box = $(id + 'Error');
        box.textContent = text || '';
        box.hidden = !text;
        if (text) {
            $(id).setAttribute('aria-invalid', 'true');
        } else {
            $(id).removeAttribute('aria-invalid');
        }
    }

    function addFile(f) {
        var n = $('nFiles').children.length + 1;
        var row = el('div', 'an-file');
        var name = el('input', 'input an-file__name');
        name.placeholder = 'ชื่อไฟล์ที่แสดง';
        name.maxLength = 255;
        name.value = f ? f.file_name : '';
        name.setAttribute('aria-label', 'ชื่อไฟล์แนบที่ ' + n);
        var url = el('input', 'input an-file__url');
        url.placeholder = 'https://… หรือ /uploads/…';
        url.maxLength = 255;
        url.value = f ? f.file_url : '';
        url.setAttribute('aria-label', 'ลิงก์ไฟล์แนบที่ ' + n);
        var del = el('button', 'an-file__del', '✕');
        del.type = 'button';
        del.setAttribute('aria-label', 'ลบไฟล์แนบที่ ' + n);
        del.addEventListener('click', function () {
            row.remove();
            $('nAddFile').focus();
        });
        row.appendChild(name);
        row.appendChild(url);
        row.appendChild(del);
        $('nFiles').appendChild(row);
        return name;
    }

    $('nAddFile').addEventListener('click', function () { addFile(null).focus(); });

    $('anNew').addEventListener('click', function () { openForm(null, this); });

    function openForm(a, trigger) {
        editing = a || null;
        form.reset();
        ['nTitle', 'nContent'].forEach(function (id) { fieldError(id, ''); });
        setAlert('anFormError', '');
        $('anModalTitle').textContent = a ? 'แก้ไขข่าว' : 'สร้างข่าว';
        $('anSave').textContent = a ? 'บันทึกการแก้ไข' : 'เผยแพร่ข่าว';
        $('nTitle').value = a ? a.title : '';
        $('nContent').value = a ? a.content : '';
        var t = form.querySelector('input[name="nTarget"][value="' + ((a && a.target_role) || 'all') + '"]');
        if (t) {
            t.checked = true;
        }
        $('nFiles').textContent = '';
        ((a && a.attachments) || []).forEach(addFile);
        $('anDelete').hidden = !a;
        dialog.open(trigger, $('nTitle'));
    }

    function readFiles() {
        var out = [];
        var bad = null;
        Array.prototype.forEach.call($('nFiles').children, function (row) {
            var name = row.querySelector('.an-file__name');
            var url = row.querySelector('.an-file__url');
            var n = name.value.trim();
            var u = url.value.trim();
            name.removeAttribute('aria-invalid');
            url.removeAttribute('aria-invalid');
            if (!n && !u) {
                return;
            }
            if (!n) {
                name.setAttribute('aria-invalid', 'true');
                bad = bad || [name, 'ใส่ชื่อไฟล์แนบให้ครบ'];
            }
            if (!validUrl(u)) {
                url.setAttribute('aria-invalid', 'true');
                bad = bad || [url, 'ลิงก์ไฟล์แนบต้องขึ้นต้นด้วย https:// หรือ / (path ในระบบ)'];
            }
            out.push({ file_name: n, file_url: u });
        });
        return bad ? { error: bad } : { files: out };
    }

    function busy(on) {
        var b = $('anSave');
        b.disabled = on;
        if (on) {
            b.setAttribute('aria-busy', 'true');
        } else {
            b.removeAttribute('aria-busy');
        }
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        setAlert('anFormError', '');
        var title = $('nTitle').value.trim();
        var content = $('nContent').value.trim();
        fieldError('nTitle', title ? '' : 'กรุณากรอกหัวข้อ');
        fieldError('nContent', content ? '' : 'กรุณากรอกเนื้อหา');
        var files = readFiles();
        if (!title || !content) {
            (title ? $('nContent') : $('nTitle')).focus();
            return;
        }
        if (files.error) {
            setAlert('anFormError', files.error[1]);
            files.error[0].focus();
            return;
        }
        var body = {
            title: title,
            content: content,
            target_role: form.querySelector('input[name="nTarget"]:checked').value,
            attachments: files.files
        };
        busy(true);
        var path = editing ? '/api/admin/announcements/' + encodeURIComponent(editing.id_announcements) : '/api/admin/announcements';
        Api.post(path, body).then(function (res) {
            busy(false);
            if (!res.ok) {
                if (res.error.code === 'INVALID_FILE_URL') {
                    setAlert('anFormError', 'ลิงก์ไฟล์แนบไม่ถูกต้อง ต้องขึ้นต้นด้วย https:// หรือ / และยาวไม่เกิน 255 ตัวอักษร');
                } else {
                    setAlert('anFormError', res.error.message);
                }
                return;
            }
            dialog.close();
            UI.toast(editing ? 'บันทึกการแก้ไขข่าวแล้ว' : 'เผยแพร่ข่าวแล้ว');
            load();
        });
    });

    $('anDelete').addEventListener('click', function () {
        var a = editing;
        if (!a) {
            return;
        }
        UI.confirm({
            title: 'ลบข่าวนี้?',
            text: '"' + a.title + '" จะหายจากหน้าข่าวของทุกคนทันที และกู้คืนไม่ได้',
            ok: 'ลบข่าว',
            danger: true
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            busy(true);
            Api.post('/api/admin/announcements/' + encodeURIComponent(a.id_announcements) + '/delete', {}).then(function (res) {
                busy(false);
                if (!res.ok) {
                    setAlert('anFormError', res.error.message);
                    return;
                }
                dialog.close();
                UI.toast('ลบข่าวแล้ว');
                load();
            });
        });
    });

    // ---------- เริ่มต้น ----------
    renderTabs();
    load();
})();
