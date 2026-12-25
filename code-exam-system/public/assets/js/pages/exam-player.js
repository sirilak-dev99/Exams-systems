(function () {
    'use strict';

    var root = document.getElementById('examPlayer');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var examId = root.dataset.exam;
    var typeLabels = {
        multiple_choice: 'ปรนัย',
        true_false: 'ถูก / ผิด',
        short_answer: 'เติมคำตอบสั้น',
        matching: 'จับคู่',
        essay: 'อัตนัย'
    };
    var startErrors = {
        NOT_ELIGIBLE: 'คุณไม่มีรายชื่อในชุดสอบนี้ ถ้าคิดว่าไม่ถูกต้อง ติดต่ออาจารย์ผู้คุมสอบ',
        NO_ACTIVE_GRANT: 'สิทธิ์สอบของคุณยังไม่เปิดใช้ ติดต่ออาจารย์ผู้คุมสอบ',
        OUTSIDE_EXAM_WINDOW: 'ยังไม่ถึงเวลาสอบ หรือหมดช่วงเวลาสอบแล้ว',
        QUOTA_EXCEEDED: 'คุณใช้สิทธิ์สอบครบจำนวนครั้งแล้ว',
        EXAM_NOT_PUBLISHED: 'ชุดสอบนี้ยังไม่เปิดให้เข้าสอบ',
        EXAM_NOT_FOUND: 'ไม่พบชุดสอบนี้ ตรวจหมายเลขชุดสอบอีกครั้ง',
        ATTEMPT_EXPIRED: 'หมดเวลาทำข้อสอบรอบนี้แล้ว'
    };
    var SAVE_DELAY = 1200;
    var RETRY_MS = 8000;
    var LOCATION_MS = 60000;
    var HEARTBEAT_MS = 60000;
    var PAUSE_POLL_MS = 10000;

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function paintQImage(fig, url) {
        var src = Api.mediaUrl(url);
        var img = fig.querySelector('img');
        fig.hidden = !src;
        if (src) {
            img.src = src;
            img.alt = 'ภาพประกอบโจทย์';
        } else {
            img.removeAttribute('src');
        }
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

    function show(id) {
        ['xpLoading', 'xpIntro', 'xpExam', 'xpDone'].forEach(function (k) {
            $(k).hidden = k !== id;
        });
        document.body.classList.toggle('is-exam', id === 'xpExam');
    }

    function setAlert(text) {
        var box = $('xpError');
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
        if (text) {
            box.scrollIntoView({ block: 'nearest' });
        }
    }

    function parseSql(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):?(\d{2})?/.exec(v || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null;
    }

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function clockText(sec) {
        sec = Math.max(0, Math.floor(sec));
        var h = Math.floor(sec / 3600);
        var m = Math.floor((sec % 3600) / 60);
        var s = sec % 60;
        return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s);
    }

    function timeText(d) {
        return d ? pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' น.' : '—';
    }

    function num(v) {
        var n = Number(v);
        return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
    }

    function seeded(seed) {
        var s = seed % 2147483647;
        if (s <= 0) {
            s += 2147483646;
        }
        return function () {
            s = s * 16807 % 2147483647;
            return (s - 1) / 2147483646;
        };
    }

    function shuffle(list, seed) {
        var out = list.slice();
        var rnd = seeded(seed);
        for (var i = out.length - 1; i > 0; i--) {
            var j = Math.floor(rnd() * (i + 1));
            var t = out[i];
            out[i] = out[j];
            out[j] = t;
        }
        return out;
    }

    function store(key, value) {
        try {
            if (value === undefined) {
                return JSON.parse(window.localStorage.getItem(key) || 'null');
            }
            if (value === null) {
                window.localStorage.removeItem(key);
            } else {
                window.localStorage.setItem(key, JSON.stringify(value));
            }
        } catch (e) { /* ไม่มีที่เก็บ */ }
        return null;
    }

    // ---------- สถานะ ----------
    var attempt = null;
    var questions = [];
    var answers = {};
    var flags = {};
    var current = 0;
    var skew = 0;
    var deadline = null;
    var tick = null;
    var submitting = false;
    var finished = false;
    var consentId = null;
    var pending = {};
    var inflight = {};
    var timers = {};
    var saveKeys = {};
    var retryTimer = null;
    var locationTimer = null;
    var resumeMode = null;
    var warned = false;
    var pausedUntil = null;
    var pauseTimer = null;

    function key(name) {
        return 'xp-' + name + '-' + (attempt ? attempt.id_attempts : examId);
    }

    function now() {
        return Date.now() + skew;
    }

    function syncClock(serverText) {
        var d = parseSql(serverText);
        if (d) {
            skew = d.getTime() - Date.now();
        }
    }

    function syncRemaining(d) {
        var end = parseSql(d.attempt && d.attempt.deadline_at);
        if (!end || d.remaining_seconds === null || d.remaining_seconds === undefined) {
            return;
        }
        var offset = end.getTime() - Number(d.remaining_seconds) * 1000 - Date.now();
        skew = Number(d.remaining_seconds) > 0 ? offset : Math.max(skew, offset);
    }

    // ---------- คีย์กันส่งซ้ำ ----------
    function keyUsedUp(res) {
        return !res.ok && res.status >= 400 && res.status < 500 && res.error.code !== 'IDEMPOTENCY_IN_PROGRESS';
    }

    // ---------- ชื่อชุดสอบ ----------
    var examTitle = 'ชุดสอบหมายเลข ' + examId;

    function loadTitle() {
        Api.get('/me/exams').then(function (res) {
            if (res.ok && !attempt) {
                syncClock(res.data.server_time);
            }
            var x = res.ok ? (res.data.exams || []).filter(function (e) { return String(e.id_exams) === String(examId); })[0] : null;
            if (!x || !x.title) {
                return;
            }
            examTitle = x.title;
            $('xpIntroTitle').textContent = x.title;
            $('xpTrail').lastElementChild.textContent = $('xpExam').hidden && $('xpDone').hidden ? x.title : $('xpTrail').lastElementChild.textContent;
            if (attempt) {
                $('xpTitle').textContent = x.title + ' · รอบที่ ' + attempt.attempt_no;
            }
            document.title = x.title + ' · ' + document.title.split('·').slice(1).join('·').trim();
            checkWindow(x);
        });
    }

    // ---------- ช่วงเวลาสอบ ----------
    var windowTimer = null;

    function sqlTime(value) {
        var t = value ? new Date(String(value).replace(' ', 'T')).getTime() : NaN;
        return isNaN(t) ? null : t;
    }

    function thaiWhen(ms) {
        var d = new Date(ms);
        var mon = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        return d.getDate() + ' ' + mon[d.getMonth()] + ' ' + (d.getFullYear() + 543) + ' เวลา '
            + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' น.';
    }

    function checkWindow(x) {
        if (attempt || resumeMode) {
            return;
        }
        var at = now();
        var open = sqlTime(x.open_at);
        var close = sqlTime(x.close_at);
        var btn = $('xpStartBtn');
        clearTimeout(windowTimer);
        var left = x.remaining_attempts;
        if (left !== null && left !== undefined && Number(left) <= 0) {
            $('xpIntroEyebrow').textContent = 'ใช้สิทธิ์สอบครบแล้ว';
            $('xpCodeField').hidden = true;
            btn.disabled = true;
            btn.hidden = true;
            var rules = document.querySelector('.xp-rules');
            if (rules) {
                rules.hidden = true;
            }
            setAlert('');
            if (!$('xpResultsLink')) {
                var link = document.createElement('a');
                link.id = 'xpResultsLink';
                link.className = 'btn btn--primary btn--lg';
                link.href = Api.url('/student/results');
                link.textContent = 'ดูผลการสอบ';
                btn.parentNode.insertBefore(link, btn.nextSibling);
            }
            $('xpQuotaNote').hidden = false;
            $('xpQuotaNote').querySelector('span').textContent = 'สอบไปแล้ว ' + num(x.attempts_used) + ' จาก ' + num(x.max_attempts) + ' ครั้ง · ถ้าต้องการสอบเพิ่มด้วยเหตุจำเป็น ติดต่ออาจารย์ผู้สอน';
            return;
        }
        if (open && at < open) {
            $('xpIntroEyebrow').textContent = 'ยังไม่ถึงเวลาสอบ';
            btn.disabled = true;
            setAlert('ชุดสอบนี้เปิดให้เริ่ม ' + thaiWhen(open) + ' · ปุ่มเริ่มทำข้อสอบจะกดได้เมื่อถึงเวลา');
            if (open - at < 864e5) {
                windowTimer = setTimeout(function () { checkWindow(x); }, open - at + 1000);
            }
            return;
        }
        if (close && at > close) {
            $('xpIntroEyebrow').textContent = 'หมดเวลาสอบแล้ว';
            btn.disabled = true;
            setAlert('ชุดสอบนี้ปิดรับเมื่อ ' + thaiWhen(close) + ' · ถ้าขาดสอบด้วยเหตุจำเป็น ติดต่ออาจารย์ผู้สอน');
            return;
        }
        $('xpIntroEyebrow').textContent = 'พร้อมเข้าสอบ';
        btn.disabled = false;
        setAlert('');
    }

    // ---------- เริ่มต้น ----------
    var timeUpNote = 'หมดเวลาสอบแล้ว ระบบส่งคำตอบที่บันทึกไว้ให้อาจารย์โดยอัตโนมัติ';

    function boot() {
        show('xpLoading');
        Api.get('/exams/' + encodeURIComponent(examId) + '/attempts/active').then(function (res) {
            if (!res.ok) {
                show('xpIntro');
                $('xpStartForm').hidden = true;
                setAlert(startErrors[res.error.code] || res.error.message);
                return;
            }
            var d = res.data;
            if (d.auto_submitted) {
                finish(d, timeUpNote);
                return;
            }
            if (!d.has_active_attempt) {
                show('xpIntro');
                return;
            }
            attempt = d.attempt;
            syncRemaining(d);
            show('xpIntro');
            resumeUi(resumeModeOf(d));
        });
    }

    // ---------- หน้ากลับเข้าสอบ ----------
    var resumeTexts = {
        code: 'กรอกรหัสเข้าสอบปัจจุบันจากผู้คุมสอบ เพื่อทำต่อจากที่ค้างไว้ คำตอบที่บันทึกไว้ยังอยู่ครบ',
        confirm: 'ผู้คุมสอบให้คุณออกจากการสอบ กดยืนยันเพื่อกลับเข้าสอบ คำตอบที่บันทึกไว้ยังอยู่ครบ',
        open: 'กดทำข้อสอบต่อเพื่อกลับเข้าสอบ คำตอบที่บันทึกไว้ยังอยู่ครบ'
    };

    function resumeModeOf(d) {
        if (d.reentry_required) {
            return 'code';
        }
        return d.attempt && Number(d.attempt.reentry_required) === 1 ? 'confirm' : 'open';
    }

    function resumeUi(mode) {
        resumeMode = mode;
        clearTimeout(windowTimer);
        $('xpStartForm').hidden = false;
        $('xpStartBtn').disabled = !!coolTimer;
        setAlert('');
        setCodeError('');
        $('xpIntroEyebrow').textContent = 'กลับเข้าสอบ';
        $('xpResumeNote').hidden = false;
        $('xpResumeText').textContent = resumeTexts[mode];
        $('xpCodeField').hidden = mode !== 'code';
        $('xpCodeHint').textContent = 'ต้องใช้รหัสปัจจุบัน รหัสเดิมอาจหมดอายุแล้ว';
        var label = mode === 'confirm' ? 'ยืนยันกลับเข้าสอบ' : 'ทำข้อสอบต่อ';
        if (coolTimer) {
            $('xpStartBtn').dataset.label = label;
        } else {
            $('xpStartBtn').textContent = label;
        }
    }

    function activeIdFrom(err) {
        var m = /attempts\/(\d+)\/resume/.exec((err && err.message) || '');
        return m ? Number(m[1]) : null;
    }

    function codeValue() {
        return $('xpCode').value.trim().toUpperCase();
    }

    function setCodeError(text) {
        var box = $('xpCodeError');
        box.textContent = text || '';
        box.hidden = !text;
        $('xpCodeField').classList.toggle('is-invalid', !!text);
        if (text) {
            $('xpCode').setAttribute('aria-invalid', 'true');
            $('xpCode').focus();
        } else {
            $('xpCode').removeAttribute('aria-invalid');
        }
    }

    function busy(on) {
        var b = $('xpStartBtn');
        b.disabled = on || !!coolTimer;
        b.setAttribute('aria-busy', on ? 'true' : 'false');
    }

    // ---------- พักก่อนลองใหม่เมื่อกดถี่เกิน ----------
    var coolTimer = null;

    function cooldown(sec, text) {
        var b = $('xpStartBtn');
        var label = b.dataset.label || b.textContent;
        b.dataset.label = label;
        clearInterval(coolTimer);
        setAlert(text);
        var left = sec;
        function tick() {
            if (left <= 0) {
                clearInterval(coolTimer);
                coolTimer = null;
                b.disabled = false;
                b.textContent = label;
                delete b.dataset.label;
                setAlert('');
                return;
            }
            b.disabled = true;
            b.textContent = 'ลองใหม่ได้ใน ' + left + ' วินาที';
            left--;
        }
        coolTimer = setInterval(tick, 1000);
        tick();
    }

    function tooFast(res) {
        if (res.status !== 429) {
            return false;
        }
        cooldown(60, res.error.message || 'กดถี่เกินกำหนด กรุณารอ 1 นาทีแล้วลองใหม่');
        return true;
    }

    $('xpCode').addEventListener('input', function () {
        this.value = this.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        setCodeError('');
    });

    $('xpStartForm').addEventListener('submit', function (e) {
        e.preventDefault();
        setAlert('');
        setCodeError('');
        if (resumeMode === 'confirm' || resumeMode === 'open') {
            resume('');
            return;
        }
        var code = codeValue();
        if (code && code.length !== 5) {
            setCodeError('รหัสเข้าสอบมี 5 ตัวอักษร');
            return;
        }
        if (resumeMode === 'code') {
            if (!code) {
                setCodeError('กรุณากรอกรหัสเข้าสอบเพื่อกลับเข้าสอบ');
                return;
            }
            if (attempt) {
                resume(code);
            } else {
                start(code);
            }
            return;
        }
        start(code);
    });

    function start(code) {
        busy(true);
        Api.post('/exams/' + encodeURIComponent(examId) + '/attempts/start', code ? { access_code: code } : {}, { quiet: true }).then(function (res) {
            busy(false);
            if (tooFast(res)) {
                return;
            }
            if (res.ok) {
                attempt = res.data.attempt;
                syncClock(attempt.started_at);
                if (res.data.consent_id) {
                    consentId = res.data.consent_id;
                    store(key('consent'), consentId);
                }
                enter(res.data.questions || [], []);
                return;
            }
            var c = res.error.code;
            if (c === 'INVALID_ACCESS_CODE') {
                setCodeError(code ? 'รหัสไม่ถูกต้อง ถูกยกเลิก หรือหมดอายุแล้ว ขอรหัสปัจจุบันจากผู้คุมสอบ' : 'ชุดสอบนี้ต้องใช้รหัสเข้าสอบ กรอกรหัสจากผู้คุมสอบ');
                return;
            }
            if (c === 'LOCATION_CONSENT_REQUIRED') {
                openModal('xpConsentModal');
                return;
            }
            if (c === 'ATTEMPT_ALREADY_IN_PROGRESS') {
                var activeId = activeIdFrom(res.error);
                if (!activeId || !code) {
                    boot();
                    return;
                }
                attempt = { id_attempts: activeId };
                resume(code);
                return;
            }
            setAlert(startErrors[c] || res.error.message);
        });
    }

    function resume(code) {
        var body = code ? { access_code: code } : {};
        if (resumeMode === 'confirm') {
            body.confirm_reentry = true;
        }
        busy(true);
        Api.post('/attempts/' + encodeURIComponent(attempt.id_attempts) + '/resume', body, { quiet: true }).then(function (res) {
            busy(false);
            if (tooFast(res)) {
                return;
            }
            if (res.ok) {
                resumeMode = null;
                attempt = res.data.attempt;
                enter(res.data.questions || [], res.data.saved_answers || []);
                return;
            }
            if (res.error.code === 'FORCE_EXIT_CONFIRM_REQUIRED') {
                resumeUi('confirm');
                return;
            }
            if (res.error.code === 'INVALID_ACCESS_CODE') {
                resumeUi('code');
                setCodeError(code ? 'รหัสไม่ถูกต้องหรือหมดอายุแล้ว ขอรหัสปัจจุบันจากผู้คุมสอบ' : 'กรุณากรอกรหัสเข้าสอบเพื่อกลับเข้าสอบ');
                return;
            }
            if (res.error.code === 'ATTEMPT_PAUSED') {
                var until = pauseTimeFrom(res.error);
                setAlert('ผู้คุมสอบพักการสอบอยู่' + (until ? 'ถึง ' + timeText(until) : '') + ' กลับเข้าสอบได้เมื่อครบเวลาพักหรือผู้คุมสอบให้สอบต่อ');
                return;
            }
            if (res.error.code === 'ATTEMPT_NOT_IN_PROGRESS') {
                finish(null, 'รอบสอบนี้ส่งแล้ว');
                return;
            }
            if (res.error.code === 'ATTEMPT_EXPIRED') {
                submit(true);
                return;
            }
            setAlert(startErrors[res.error.code] || res.error.message);
        });
    }

    // ---------- ยินยอมตำแหน่ง ----------
    function locate() {
        return new Promise(function (resolve, reject) {
            if (!navigator.geolocation) {
                reject(new Error('เบราว์เซอร์นี้ระบุตำแหน่งไม่ได้ ลองเปิดด้วย Chrome หรือ Safari'));
                return;
            }
            navigator.geolocation.getCurrentPosition(resolve, function (err) {
                reject(new Error(err.code === 1
                    ? 'คุณปิดสิทธิ์ตำแหน่งไว้ เปิดสิทธิ์ตำแหน่งให้เว็บไซต์นี้ในการตั้งค่าเบราว์เซอร์ แล้วลองอีกครั้ง'
                    : 'หาตำแหน่งไม่สำเร็จ ลองอีกครั้งในที่ที่สัญญาณดีขึ้น'));
            }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
        });
    }

    $('xpConsentOk').addEventListener('click', function () {
        var btn = this;
        var box = $('xpConsentError');
        box.hidden = true;
        btn.disabled = true;
        locate().then(function () {
            return Api.post('/exams/' + encodeURIComponent(examId) + '/location-consents', { consent_given: true, consent_version: 'v1' });
        }).then(function (res) {
            btn.disabled = false;
            if (!res.ok) {
                throw new Error(res.error.message);
            }
            closeModal();
            start(codeValue());
        }).catch(function (err) {
            btn.disabled = false;
            box.querySelector('b').textContent = err.message;
            box.hidden = false;
        });
    });

    function sendLocation() {
        if (!consentId || finished || !attempt) {
            return;
        }
        locate().then(function (pos) {
            return Api.post('/attempts/' + encodeURIComponent(attempt.id_attempts) + '/locations', {
                consent_id: consentId,
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                accuracy_meters: pos.coords.accuracy
            });
        }).then(function (res) {
            if (res && !res.ok && (res.error.code === 'CONSENT_INVALID_OR_REVOKED' || res.error.code === 'CONSENT_ATTEMPT_MISMATCH')) {
                stopLocation();
            }
        }).catch(function () { /* ลองรอบถัดไป */ });
    }

    // ---------- เข้าห้องสอบ ----------
    function enter(list, saved) {
        questions = list.slice();
        if (!questions.length) {
            show('xpIntro');
            $('xpStartForm').hidden = true;
            setAlert('ชุดสอบนี้ยังไม่มีข้อสอบ ติดต่ออาจารย์ผู้คุมสอบ');
            return;
        }
        saved.forEach(function (a) {
            answers[a.exam_question_id] = {
                text: a.answer_text,
                options: (a.selected_option_ids || []).map(Number)
            };
        });
        var local = store(key('pending')) || {};
        Object.keys(local).forEach(function (id) {
            answers[id] = local[id];
            pending[id] = true;
        });
        flags = store(key('flags')) || {};
        consentId = consentId || store(key('consent'));
        deadline = parseSql(attempt.deadline_at);
        $('xpTitle').textContent = examTitle + ' · รอบที่ ' + attempt.attempt_no;
        $('xpTrail').lastElementChild.textContent = 'ทำข้อสอบ';
        setAlert('');
        show('xpExam');
        buildMap();
        current = Number(store(key('at'))) || 0;
        setMode(store(key('mode')) === 'all' ? 'all' : 'one');
        startClock();
        keepAwake();
        recoverAway();
        awayStatus();
        window.addEventListener('beforeunload', guard);
        window.addEventListener('online', flushAll);
        if (waiting().length) {
            flushAll();
        }
        if (consentId) {
            sendLocation();
            locationTimer = setInterval(sendLocation, LOCATION_MS);
        }
        geoBadge();
    }

    // ---------- ยกเลิกความยินยอมบันทึกพิกัด ----------
    function geoBadge() {
        $('xpGeo').hidden = !consentId || finished;
    }

    function stopLocation() {
        clearInterval(locationTimer);
        locationTimer = null;
        consentId = null;
        store(key('consent'), null);
        geoBadge();
    }

    $('xpGeoStop').addEventListener('click', function () {
        var btn = this;
        var id = consentId;
        if (!id) {
            return;
        }
        UI.confirm({
            title: 'หยุดบันทึกพิกัด?',
            text: 'ระบบจะหยุดส่งตำแหน่งของคุณทันที · ทำข้อสอบต่อได้ตามปกติ แต่ระบบจะบันทึกว่าคุณยกเลิกการยินยอมระหว่างสอบ',
            ok: 'หยุดบันทึกพิกัด'
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            Api.post('/location-consents/' + encodeURIComponent(id) + '/revoke', {}, { quiet: true }).then(function (res) {
                btn.disabled = false;
                if (!res.ok && res.error.code !== 'CONSENT_ALREADY_REVOKED') {
                    UI.toast(res.error.message || 'ยกเลิกไม่สำเร็จ ลองอีกครั้ง', 'danger');
                    return;
                }
                stopLocation();
                UI.toast('หยุดบันทึกพิกัดแล้ว');
            });
        });
    });

    // ---------- รักษาการเชื่อมต่อ ----------
    var beatTimer = null;
    var lastBeat = Date.now();

    function heartbeat() {
        if (finished) {
            return;
        }
        lastBeat = Date.now();
        Api.get('/exams/' + encodeURIComponent(examId) + '/attempts/active').then(function (res) {
            if (!res.ok || finished || submitting || !attempt || $('xpExam').hidden) {
                return;
            }
            var d = res.data;
            if (d.auto_submitted) {
                finish(d, timeUpNote);
                return;
            }
            if (!d.has_active_attempt || !d.attempt || String(d.attempt.id_attempts) !== String(attempt.id_attempts)) {
                finish(null, 'รอบสอบนี้ถูกส่งหรือปิดไปแล้ว คำตอบที่บันทึกไว้ส่งถึงอาจารย์แล้ว');
                return;
            }
            if (Number(d.attempt.reentry_required) === 1) {
                lockForReentry(resumeModeOf(d));
                return;
            }
            var dl = parseSql(d.attempt.deadline_at);
            if (dl) {
                deadline = dl;
                syncRemaining(d);
                if (warned && deadline.getTime() - now() > 300000) {
                    warned = false;
                    $('xpLowTime').hidden = true;
                }
            }
            var until = parseSql(d.attempt.locked_until);
            if (until && until.getTime() > now()) {
                pauseExam(until);
            } else if (pausedUntil) {
                resumeExam();
            }
        });
    }

    // ---------- พักการสอบ ----------
    function pauseTimeFrom(err) {
        var m = /\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?/.exec((err && err.message) || '');
        return m ? parseSql(m[0]) : null;
    }

    function pauseExam(until) {
        var first = !pausedUntil;
        pausedUntil = until;
        $('xpPauseUntil').textContent = timeText(until);
        if (!first) {
            return;
        }
        Object.keys(timers).forEach(function (id) { clearTimeout(timers[id]); });
        clearTimeout(retryTimer);
        offline(false);
        $('xpLowTime').hidden = true;
        closeModal();
        $('xpExam').inert = true;
        openModal('xpPauseModal');
        $('xpPauseTitle').focus();
        startClock();
        clearInterval(pauseTimer);
        pauseTimer = setInterval(renderPause, 1000);
        renderPause();
    }

    function renderPause() {
        var left = (pausedUntil.getTime() - now()) / 1000;
        var note = left > 0
            ? 'เวลาสอบหยุดนับไว้ และจะให้ทำต่ออัตโนมัติเมื่อครบเวลาพัก'
            : 'ครบเวลาพักแล้ว กำลังกลับเข้าสอบ…';
        $('xpPauseClock').textContent = left > 0 ? clockText(Math.ceil(left)) : '00:00';
        if ($('xpPauseNote').textContent !== note) {
            $('xpPauseNote').textContent = note;
        }
        if (Date.now() - lastBeat >= (left > 0 ? PAUSE_POLL_MS : 3000)) {
            heartbeat();
        }
    }

    function clearPause() {
        clearInterval(pauseTimer);
        pausedUntil = null;
        $('xpExam').inert = false;
        if (openModalEl === $('xpPauseModal')) {
            closeModal();
        }
    }

    function resumeExam() {
        clearPause();
        startClock();
        flushAll();
        UI.toast('สอบต่อได้แล้ว', 'info');
    }

    function startHeartbeat() {
        clearInterval(beatTimer);
        beatTimer = setInterval(heartbeat, HEARTBEAT_MS);
    }

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState !== 'visible') {
            return;
        }
        keepAwake();
        if (pausedUntil || Date.now() - lastBeat > HEARTBEAT_MS) {
            heartbeat();
        }
    });

    // ---------- บันทึกการออกจากหน้าสอบ ----------
    var lastSent = {};
    var awayFrom = null;
    var awayType = null;
    var blurTimer = null;

    function watching() {
        return !!attempt && !finished && !submitting && !pausedUntil && !$('xpExam').hidden;
    }

    function logEvent(type, meta, slot) {
        if (!attempt || finished) {
            return;
        }
        var t = Date.now();
        var k = slot || type;
        if (lastSent[k] && t - lastSent[k] < 3000) {
            return;
        }
        lastSent[k] = t;
        Api.post('/attempts/' + encodeURIComponent(attempt.id_attempts) + '/proctor-events', { event_type: type, meta: meta || {} }, { quiet: true }).then(function (res) {
            if (res.ok && AWAY_TYPES.indexOf(type) !== -1) {
                awayStatus();
            }
        });
    }

    // ---------- คำเตือนการออกจากหน้าสอบ ----------
    var AWAY_TYPES = ['tab_switch', 'window_blur', 'visibility_hidden', 'fullscreen_exit'];
    var awaySeen = 0;

    function awayStatus() {
        if (!attempt || finished) {
            return;
        }
        Api.get('/attempts/' + encodeURIComponent(attempt.id_attempts) + '/proctor-status').then(function (res) {
            if (!res.ok || finished) {
                return;
            }
            var n = Number(res.data.switch_count) || 0;
            if (n > awaySeen) {
                awaySeen = n;
                $('xpAwayCount').textContent = n;
                $('xpAway').hidden = false;
            }
        });
    }

    $('xpAwayClose').addEventListener('click', function () {
        $('xpAway').hidden = true;
    });

    function leave(type) {
        if (!watching() || awayFrom) {
            return;
        }
        awayFrom = Date.now();
        awayType = type;
        store(key('away'), { type: type, at: awayFrom });
    }

    function back() {
        if (!awayFrom) {
            return;
        }
        var ms = Date.now() - awayFrom;
        var type = awayType;
        awayFrom = null;
        awayType = null;
        store(key('away'), null);
        if (type === 'window_blur' && ms < 1500) {
            return;
        }
        logEvent(type, { away_ms: ms, away_seconds: Math.round(ms / 1000) });
    }

    function recoverAway() {
        var a = store(key('away'));
        store(key('away'), null);
        if (a && a.type) {
            logEvent(a.type, { away_ms: null, away_seconds: null, recovered: true });
        }
    }

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') {
            clearTimeout(blurTimer);
            if (awayType === 'window_blur') {
                awayType = 'visibility_hidden';
                store(key('away'), { type: awayType, at: awayFrom });
            }
            leave('visibility_hidden');
        } else {
            back();
        }
    });
    window.addEventListener('blur', function () {
        clearTimeout(blurTimer);
        blurTimer = setTimeout(function () {
            if (document.visibilityState === 'visible' && !document.hasFocus()) {
                leave('window_blur');
            }
        }, 400);
    });
    window.addEventListener('focus', function () {
        clearTimeout(blurTimer);
        if (awayType === 'window_blur') {
            back();
        }
    });
    ['copy', 'paste'].forEach(function (name) {
        $('xpExam').addEventListener(name, function () {
            if (watching()) {
                logEvent('copy_paste', { action: name }, 'copy_paste-' + name);
            }
        });
    });

    // ---------- เต็มจอ ----------
    var full = $('xpFull');
    if (!document.fullscreenEnabled) {
        full.hidden = true;
    }

    function syncFull() {
        var on = !!document.fullscreenElement;
        full.setAttribute('aria-pressed', String(on));
        full.title = on ? 'ออกจากเต็มจอ' : 'เต็มจอ';
        $('xpFullLabel').textContent = full.title;
        document.body.classList.toggle('is-fullscreen', on);
    }

    full.addEventListener('click', function () {
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(function () { /* ออกแล้ว */ });
        } else {
            document.documentElement.requestFullscreen().catch(function () { UI.toast('เบราว์เซอร์นี้เปิดเต็มจอไม่ได้', 'info'); });
        }
    });
    document.addEventListener('fullscreenchange', syncFull);

    // ---------- กันจอดับ ----------
    var wakeLock = null;

    function keepAwake() {
        if (wakeLock || finished || !navigator.wakeLock || $('xpExam').hidden || document.visibilityState !== 'visible') {
            return;
        }
        navigator.wakeLock.request('screen').then(function (lock) {
            wakeLock = lock;
            lock.addEventListener('release', function () { wakeLock = null; });
        }).catch(function () { /* เบราว์เซอร์ไม่อนุญาต */ });
    }

    function releaseAwake() {
        if (wakeLock) {
            wakeLock.release().catch(function () { /* ปล่อยแล้ว */ });
            wakeLock = null;
        }
    }

    // ---------- หมดเวลาเข้าสู่ระบบ ----------
    var sessionLost = false;

    Api.onUnauthorized(function () {
        if (sessionLost || finished) {
            return;
        }
        sessionLost = true;
        closeModal();
        $('xpLoginError').hidden = true;
        $('xpLoginPw').value = '';
        openModal('xpLoginModal');
        $('xpLoginPw').focus();
    });

    $('xpLoginForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var pw = $('xpLoginPw').value;
        var err = $('xpLoginError');
        if (!pw) {
            err.querySelector('b').textContent = 'กรุณากรอกรหัสผ่าน';
            err.hidden = false;
            $('xpLoginPw').focus();
            return;
        }
        var btn = $('xpLoginGo');
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        Api.post('/login', { identifier: $('xpLoginId').value, password: pw }).then(function (res) {
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
            if (!res.ok) {
                err.querySelector('b').textContent = res.error.code === 'INVALID_CREDENTIALS' ? 'รหัสผ่านไม่ถูกต้อง ลองอีกครั้ง' : res.error.message;
                err.hidden = false;
                $('xpLoginPw').select();
                return;
            }
            if (String(res.data.user.id_users) !== String(root.dataset.user)) {
                window.location.href = Api.url('/student/exams');
                return;
            }
            sessionLost = false;
            $('xpLoginPw').value = '';
            closeModal();
            UI.toast('เข้าสู่ระบบแล้ว ทำข้อสอบต่อได้เลย');
            offline(false);
            heartbeat();
            if (attempt && !finished) {
                flushAll();
            }
        });
    });

    function guard(e) {
        if (!finished && waiting().length) {
            e.preventDefault();
            e.returnValue = '';
        }
    }

    // ---------- เวลา ----------
    function startClock() {
        clearInterval(tick);
        render();
        tick = setInterval(render, 1000);

        function render() {
            if (!deadline || finished) {
                return;
            }
            var left = (deadline.getTime() - Math.max(now(), pausedUntil ? pausedUntil.getTime() : 0)) / 1000;
            $('xpClock').textContent = clockText(left);
            var started = parseSql(attempt.started_at);
            var total = started ? deadline.getTime() - started.getTime() : 0;
            $('xpTimeLine').style.width = total > 0 ? Math.max(0, Math.min(100, left * 1000 / total * 100)) + '%' : '100%';
            $('xpTimeLine').classList.toggle('is-low', left <= 300);
            $('xpTimer').classList.toggle('is-low', left <= 300);
            $('xpTimer').setAttribute('aria-label', 'เหลือเวลา ' + clockText(left) + ' ส่งภายใน ' + timeText(deadline));
            if (left <= 300 && left > 0 && !warned) {
                warned = true;
                $('xpLowTime').hidden = false;
                if (navigator.vibrate) {
                    navigator.vibrate(200);
                }
            }
            if (left <= 0 && !pausedUntil) {
                clearInterval(tick);
                autoSubmit();
            }
        }
    }

    function notify(text) {
        $('xpSave').textContent = text;
    }

    // ---------- แผนที่ข้อ ----------
    function answered(q) {
        var a = answers[q.id_exam_questions];
        if (!a) {
            return false;
        }
        if (a.options && a.options.length) {
            return true;
        }
        if (q.type === 'matching') {
            return !!a.text && a.text.split('\n').some(function (line) { return /\S\s=\s\S/.test(line); });
        }
        return !!(a.text && a.text.trim());
    }

    function buildMap() {
        var map = $('xpMap');
        map.textContent = '';
        questions.forEach(function (q, i) {
            var li = el('li');
            var b = el('button', 'xp-map__btn', String(i + 1));
            b.type = 'button';
            b.dataset.index = i;
            li.appendChild(b);
            map.appendChild(li);
        });
        refreshMap();
    }

    function refreshMap() {
        var done = 0;
        Array.prototype.forEach.call($('xpMap').querySelectorAll('button'), function (b, i) {
            var q = questions[i];
            var isDone = answered(q);
            var isFlag = !!flags[q.id_exam_questions];
            done += isDone ? 1 : 0;
            b.classList.toggle('is-done', isDone);
            b.classList.toggle('is-flag', isFlag);
            b.classList.toggle('is-current', i === current);
            if (i === current) {
                b.setAttribute('aria-current', 'step');
            } else {
                b.removeAttribute('aria-current');
            }
            b.setAttribute('aria-label', 'ข้อ ' + (i + 1) + (isDone ? ' ตอบแล้ว' : ' ยังไม่ตอบ') + (isFlag ? ' ทำเครื่องหมายทบทวน' : ''));
        });
        $('xpProgress').textContent = 'ตอบแล้ว ' + done + ' / ' + questions.length;
        $('xpMeter').style.width = (questions.length ? done / questions.length * 100 : 0) + '%';
    }

    $('xpMap').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-index]');
        if (b) {
            go(Number(b.dataset.index), true);
        }
    });

    // ---------- แสดงข้อ ----------
    function go(i, focus) {
        current = Math.min(Math.max(0, i), questions.length - 1);
        store(key('at'), current);
        if (mode === 'all') {
            refreshMap();
            var item = $('xpItem' + current);
            if (item && focus) {
                item.scrollIntoView({ block: 'start', behavior: 'smooth' });
                item.focus({ preventScroll: true });
            }
            return;
        }
        var q = questions[current];
        $('xpQNo').textContent = 'ข้อ ' + (current + 1) + ' จาก ' + questions.length;
        $('xpQMeta').textContent = (typeLabels[q.type] || q.type) + ' · ' + num(q.score) + ' คะแนน';
        $('xpQText').textContent = q.text || '';
        paintQImage($('xpQImg'), q.image);
        var flag = $('xpFlag');
        flag.setAttribute('aria-pressed', flags[q.id_exam_questions] ? 'true' : 'false');
        flag.textContent = flags[q.id_exam_questions] ? '★ ทำเครื่องหมายทบทวนแล้ว' : '☆ ทบทวนข้อนี้ภายหลัง';
        renderAnswer(q);
        $('xpPrev').disabled = current === 0;
        $('xpNext').textContent = current === questions.length - 1 ? 'ตรวจทานและส่ง' : 'ข้อถัดไป →';
        refreshMap();
        if (focus) {
            $('xpQuestion').focus();
        }
    }

    $('xpPrev').addEventListener('click', function () { go(current - 1, true); });
    $('xpNext').addEventListener('click', function () {
        if (current === questions.length - 1) {
            openSubmit();
            return;
        }
        go(current + 1, true);
    });

    $('xpFlag').addEventListener('click', function () {
        var id = questions[current].id_exam_questions;
        if (flags[id]) {
            delete flags[id];
        } else {
            flags[id] = 1;
        }
        store(key('flags'), flags);
        go(current);
    });

    // ---------- โหมดทีละข้อ / ทุกข้อ ----------
    var mode = 'one';

    function flagText(id) {
        return flags[id] ? '★ ทำเครื่องหมายทบทวนแล้ว' : '☆ ทบทวนข้อนี้ภายหลัง';
    }

    function buildAll() {
        var box = $('xpAll');
        box.textContent = '';
        questions.forEach(function (q, i) {
            var id = q.id_exam_questions;
            var card = el('section', 'xp-q card xp-all__item');
            card.id = 'xpItem' + i;
            card.tabIndex = -1;
            card.setAttribute('aria-labelledby', 'xpItemNo' + i);
            var head = el('div', 'xp-q__head');
            var h = el('h2', '', 'ข้อ ' + (i + 1) + ' จาก ' + questions.length);
            h.id = 'xpItemNo' + i;
            head.appendChild(h);
            head.appendChild(el('span', 'xp-q__meta', (typeLabels[q.type] || q.type) + ' · ' + num(q.score) + ' คะแนน'));
            var flag = el('button', 'xp-flag', flagText(id));
            flag.type = 'button';
            flag.dataset.flag = i;
            flag.setAttribute('aria-pressed', flags[id] ? 'true' : 'false');
            head.appendChild(flag);
            card.appendChild(head);
            card.appendChild(el('div', 'xp-q__text', q.text || ''));
            if (q.image) {
                var fig = el('figure', 'xp-q__img');
                fig.appendChild(el('img'));
                paintQImage(fig, q.image);
                card.appendChild(fig);
            }
            var ans = el('div', 'xp-q__answer');
            renderAnswer(q, ans);
            card.appendChild(ans);
            card.addEventListener('focusin', function () {
                if (current !== i) {
                    current = i;
                    store(key('at'), current);
                    refreshMap();
                }
            });
            box.appendChild(card);
        });
        var foot = el('div', 'xp-all__foot');
        var send = el('button', 'btn btn--primary btn--lg', 'ตรวจทานและส่ง');
        send.type = 'button';
        send.addEventListener('click', function () { openSubmit(); });
        foot.appendChild(send);
        box.appendChild(foot);
    }

    function setMode(m) {
        mode = m;
        store(key('mode'), m);
        document.querySelectorAll('.xp-mode button').forEach(function (b) {
            b.setAttribute('aria-pressed', b.dataset.mode === m ? 'true' : 'false');
        });
        $('xpQuestion').hidden = m === 'all';
        $('xpAll').hidden = m !== 'all';
        if (m === 'all') {
            $('xpQAnswer').textContent = '';
            buildAll();
            go(current, false);
        } else {
            $('xpAll').textContent = '';
            go(current);
        }
    }

    document.querySelector('.xp-mode').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-mode]');
        if (b && b.dataset.mode !== mode) {
            setMode(b.dataset.mode);
        }
    });

    $('xpAll').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-flag]');
        if (!b) {
            return;
        }
        var id = questions[Number(b.dataset.flag)].id_exam_questions;
        if (flags[id]) {
            delete flags[id];
        } else {
            flags[id] = 1;
        }
        store(key('flags'), flags);
        b.setAttribute('aria-pressed', flags[id] ? 'true' : 'false');
        b.textContent = flagText(id);
        refreshMap();
    });

    function optionOrder(q) {
        var opts = (q.options || []).slice().sort(function (a, b) { return Number(a.sort_order) - Number(b.sort_order); });
        return Number(q.shuffle_options) === 1 ? shuffle(opts, Number(attempt.id_attempts) * 7919 + Number(q.id_exam_questions)) : opts;
    }

    function renderAnswer(q, target) {
        var box = target || $('xpQAnswer');
        box.textContent = '';
        var id = q.id_exam_questions;
        var a = answers[id] || { text: null, options: [] };
        var name = 'xpA' + id;

        if (q.type === 'multiple_choice' || q.type === 'true_false') {
            var multi = !!Number(q.multi_select);
            var fs = el('fieldset', 'xp-opts');
            var lg = el('legend', 'sr-only', multi ? 'เลือกได้มากกว่า 1 คำตอบ' : 'เลือก 1 คำตอบ');
            fs.appendChild(lg);
            if (multi) {
                box.appendChild(el('p', 'xp-hint', 'เลือกได้มากกว่า 1 คำตอบ'));
            }
            optionOrder(q).forEach(function (o, i) {
                var label = el('label', 'xp-opt');
                var input = el('input');
                input.type = multi ? 'checkbox' : 'radio';
                input.name = name;
                input.value = o.id_question_options;
                input.checked = a.options.indexOf(Number(o.id_question_options)) !== -1;
                label.appendChild(input);
                label.appendChild(el('span', 'xp-opt__mark', q.type === 'true_false' ? '' : 'กขคดจฉชซ'.charAt(i)));
                label.appendChild(el('span', 'xp-opt__text', o.text));
                if (o.image) {
                    var oi = el('img', 'xp-opt__img');
                    oi.src = Api.mediaUrl(o.image);
                    oi.alt = 'ภาพประกอบตัวเลือก ' + (q.type === 'true_false' ? '' : 'กขคดจฉชซ'.charAt(i));
                    oi.loading = 'lazy';
                    label.appendChild(oi);
                }
                fs.appendChild(label);
            });
            fs.addEventListener('change', function () {
                var ids = Array.prototype.map.call(fs.querySelectorAll('input:checked'), function (x) { return Number(x.value); });
                setAnswer(q, { text: null, options: ids }, 0);
            });
            box.appendChild(fs);
            return;
        }

        if (q.type === 'matching') {
            renderMatching(q, a, box);
            return;
        }

        var field = el('div', 'field');
        var lab = el('label', 'field__label', q.type === 'essay' ? 'คำตอบของคุณ' : 'พิมพ์คำตอบ');
        lab.htmlFor = name;
        var input2 = el(q.type === 'essay' ? 'textarea' : 'input', q.type === 'essay' ? 'textarea textarea--lg xp-essay' : 'input');
        input2.id = name;
        input2.value = a.text || '';
        input2.autocomplete = 'off';
        input2.spellcheck = false;
        field.appendChild(lab);
        field.appendChild(input2);
        if (q.type === 'essay') {
            var count = el('span', 'field__hint', '');
            var upd = function () { count.textContent = input2.value.trim().length + ' ตัวอักษร'; };
            upd();
            field.appendChild(count);
            input2.addEventListener('input', upd);
        }
        input2.addEventListener('input', function () {
            setAnswer(q, { text: input2.value, options: [] }, SAVE_DELAY);
        });
        input2.addEventListener('blur', function () {
            if (pending[id]) {
                flush(id);
            }
        });
        box.appendChild(field);
    }

    function renderMatching(q, a, box) {
        var opts = (q.options || []).slice().sort(function (x, y) { return Number(x.sort_order) - Number(y.sort_order); });
        var pairs;
        var rights;
        if (Array.isArray(q.matching_choices) && q.matching_choices.length) {
            // ---------- รูปแบบใหม่: ซ้ายอยู่ใน options ขวาอยู่ใน matching_choices ----------
            pairs = opts.map(function (o) { return { left: String(o.text || '').trim() }; }).filter(function (p) { return p.left; });
            rights = q.matching_choices.map(String).sort();
        } else {
            pairs = opts.map(function (o) {
                var t = String(o.text || '');
                var at = t.indexOf('=');
                return at > 0 ? { left: t.slice(0, at).trim(), right: t.slice(at + 1).trim() } : null;
            }).filter(Boolean);
            rights = pairs.map(function (p) { return p.right; });
        }
        rights = shuffle(rights, Number(attempt.id_attempts) * 104729 + Number(q.id_exam_questions));
        if (!pairs.length) {
            box.appendChild(el('p', 'xp-hint', 'ข้อนี้ยังแสดงตัวเลือกจับคู่ไม่ได้ · แจ้งอาจารย์ผู้คุมสอบ'));
            return;
        }
        var chosen = {};
        String(a.text || '').split('\n').forEach(function (line) {
            var at = line.indexOf(' = ');
            if (at > 0) {
                chosen[line.slice(0, at)] = line.slice(at + 3);
            }
        });
        box.appendChild(el('p', 'xp-hint', 'เลือกคำตอบทางขวาให้ตรงกับแต่ละข้อทางซ้าย'));
        var list = el('div', 'xp-match');
        pairs.forEach(function (p, i) {
            var row = el('div', 'xp-match__row');
            var sid = 'xpM' + q.id_exam_questions + '_' + i;
            var lab = el('label', 'xp-match__left', p.left);
            lab.htmlFor = sid;
            var sel = el('select', 'select');
            sel.id = sid;
            sel.dataset.left = p.left;
            sel.appendChild(el('option', null, '— เลือกคู่ —')).value = '';
            rights.forEach(function (r) {
                var op = el('option', null, r);
                op.value = r;
                op.selected = chosen[p.left] === r;
                sel.appendChild(op);
            });
            row.appendChild(lab);
            row.appendChild(sel);
            list.appendChild(row);
        });
        list.addEventListener('change', function () {
            var lines = Array.prototype.map.call(list.querySelectorAll('select'), function (s) {
                return s.value ? s.dataset.left + ' = ' + s.value : '';
            }).filter(Boolean);
            setAnswer(q, { text: lines.join('\n'), options: [] }, 0);
        });
        box.appendChild(list);
    }

    // ---------- บันทึกคำตอบ ----------
    function savedState(text) {
        $('xpSave').className = 'xp-save' + (text === 'error' ? ' is-error' : text === 'busy' ? ' is-busy' : '');
        $('xpSave').textContent = text === 'busy' ? 'กำลังบันทึก…' : text === 'error' ? 'ยังไม่ได้บันทึก' : '✓ บันทึกแล้ว ' + timeText(new Date(now()));
    }

    function waiting() {
        return Object.keys(pending).filter(function (id) { return pending[id] || inflight[id]; });
    }

    function persistPending() {
        var out = {};
        waiting().forEach(function (id) { out[id] = answers[id]; });
        store(key('pending'), Object.keys(out).length ? out : null);
    }

    function setAnswer(q, value, delay) {
        if (finished || submitting) {
            return;
        }
        var id = q.id_exam_questions;
        answers[id] = value;
        pending[id] = true;
        persistPending();
        refreshMap();
        clearTimeout(timers[id]);
        timers[id] = setTimeout(function () { flush(id); }, delay);
    }

    function flush(id) {
        clearTimeout(timers[id]);
        if (inflight[id]) {
            return inflight[id].then(function () { return pending[id] && !finished ? flush(id) : null; });
        }
        if (!pending[id] || finished || pausedUntil) {
            return Promise.resolve();
        }
        var q = questions.filter(function (x) { return String(x.id_exam_questions) === String(id); })[0];
        var a = answers[id];
        pending[id] = false;
        savedState('busy');
        var body = {
            exam_question_id: Number(id),
            answer_text: a.text === null || a.text === undefined ? null : String(a.text),
            selected_option_ids: a.options || [],
            save_mode: 'autosave',
            displayed_order: q ? questions.indexOf(q) + 1 : null
        };
        var sig = JSON.stringify(body);
        if (!saveKeys[id] || saveKeys[id].sig !== sig) {
            saveKeys[id] = { sig: sig, key: Api.newKey() };
        }
        inflight[id] = Api.post('/attempts/' + encodeURIComponent(attempt.id_attempts) + '/answers', body, {
            headers: { 'Idempotency-Key': saveKeys[id].key }
        }).then(function (res) {
            inflight[id] = null;
            if (keyUsedUp(res)) {
                delete saveKeys[id];
            }
            if (res.ok) {
                delete saveKeys[id];
                if (res.data.answer && res.data.answer.answered_at) {
                    syncClock(res.data.answer.answered_at);
                }
                if (!pending[id]) {
                    delete pending[id];
                }
                persistPending();
                offline(false);
                if (pending[id]) {
                    return flush(id);
                }
                if (!waiting().length) {
                    savedState('ok');
                }
                return null;
            }
            pending[id] = true;
            persistPending();
            return handleSaveError(res);
        });
        return inflight[id];
    }

    function flushAll() {
        return Promise.all(Object.keys(pending).map(flush));
    }

    function handleSaveError(res) {
        var c = res.error.code;
        if (c === 'ATTEMPT_LOCKED' || c === 'ATTEMPT_NOT_IN_PROGRESS') {
            finish(null, 'รอบสอบนี้ถูกส่งหรือปิดไปแล้ว');
            return null;
        }
        if (c === 'ATTEMPT_EXPIRED') {
            autoSubmit();
            return null;
        }
        if (c === 'REENTRY_REQUIRED') {
            lockForReentry();
            return null;
        }
        if (c === 'ATTEMPT_PAUSED') {
            pauseExam(pauseTimeFrom(res.error) || new Date(now() + PAUSE_POLL_MS));
            heartbeat();
            return null;
        }
        if (c === 'IDEMPOTENCY_IN_PROGRESS' || c === 'IDEMPOTENCY_KEY_CONFLICT') {
            savedState('busy');
            clearTimeout(retryTimer);
            retryTimer = setTimeout(flushAll, 1500);
            return null;
        }
        savedState('error');
        offline(true, res.status === 0 ? null : res.error.message);
        clearTimeout(retryTimer);
        retryTimer = setTimeout(flushAll, RETRY_MS);
        return null;
    }

    function offline(on, text) {
        $('xpOffline').hidden = !on;
        if (on) {
            $('xpOfflineText').textContent = text || 'ตรวจสอบอินเทอร์เน็ต ระบบจะลองบันทึกให้ใหม่อัตโนมัติ อย่าปิดหน้านี้';
        }
    }

    function lockForReentry(mode) {
        clearInterval(tick);
        clearInterval(locationTimer);
        clearPause();
        closeModal();
        $('xpCode').value = '';
        show('xpIntro');
        resumeUi(mode || 'confirm');
        $('xpResumeText').textContent = resumeMode === 'code'
            ? 'ผู้คุมสอบให้ยืนยันรหัสเข้าสอบอีกครั้ง คำตอบที่ยังไม่ได้บันทึกจะถูกส่งให้หลังยืนยัน'
            : 'ผู้คุมสอบให้คุณออกจากการสอบ กดยืนยันเพื่อกลับเข้าสอบ คำตอบที่ยังไม่ได้บันทึกจะถูกส่งให้หลังยืนยัน';
        $(resumeMode === 'code' ? 'xpCode' : 'xpStartBtn').focus();
    }

    // ---------- ส่งข้อสอบ ----------
    function openSubmit() {
        var missing = [];
        var flagged = 0;
        questions.forEach(function (q, i) {
            if (!answered(q)) {
                missing.push(i);
            }
            if (flags[q.id_exam_questions]) {
                flagged++;
            }
        });
        var done = questions.length - missing.length;
        $('xpSubmitSummary').textContent = 'ตอบแล้ว ' + done + ' จาก ' + questions.length + ' ข้อ'
            + (missing.length ? ' · ยังไม่ตอบ ' + missing.length + ' ข้อ' : ' ครบทุกข้อ')
            + (flagged ? ' · ทำเครื่องหมายทบทวนไว้ ' + flagged + ' ข้อ' : '');
        var list = $('xpSubmitList');
        list.textContent = '';
        list.hidden = !missing.length;
        if (missing.length) {
            list.appendChild(el('span', 'small', 'ข้อที่ยังไม่ตอบ:'));
            missing.forEach(function (i) {
                var b = el('button', 'xp-chip', 'ข้อ ' + (i + 1));
                b.type = 'button';
                b.addEventListener('click', function () {
                    closeModal();
                    go(i, true);
                });
                list.appendChild(b);
            });
        }
        openModal('xpSubmitModal');
    }

    $('xpSubmitOpen').addEventListener('click', openSubmit);
    $('xpSubmitConfirm').addEventListener('click', function () {
        submit(false);
    });

    function autoSubmit() {
        if (finished || submitting) {
            return;
        }
        closeModal();
        notify('หมดเวลา กำลังส่งข้อสอบ…');
        submit(true);
    }

    function submit(auto) {
        if (submitting || finished) {
            return;
        }
        submitting = true;
        var btn = $('xpSubmitConfirm');
        btn.disabled = true;
        $('xpSubmitOpen').disabled = true;
        flushAll().then(function () {
            if (!auto && waiting().length) {
                return { ok: false, status: 0, error: { code: 'UNSAVED', message: 'ยังบันทึกคำตอบบางข้อไม่ได้' } };
            }
            var submitKey = store(key('submitKey'));
            if (!submitKey) {
                submitKey = Api.newKey();
                store(key('submitKey'), submitKey);
            }
            return Api.post('/attempts/' + encodeURIComponent(attempt.id_attempts) + '/submit', {}, {
                headers: { 'Idempotency-Key': submitKey }
            });
        }).then(function (res) {
            btn.disabled = false;
            if (res.ok) {
                finish(res.data, auto ? 'หมดเวลาสอบ ระบบส่งคำตอบที่บันทึกไว้ให้แล้ว' : null);
                return;
            }
            if (keyUsedUp(res)) {
                store(key('submitKey'), null);
            }
            if (res.error.code === 'ATTEMPT_ALREADY_SUBMITTED') {
                finish(null, 'รอบสอบนี้ส่งไปแล้ว');
                return;
            }
            if (res.error.code === 'IDEMPOTENCY_IN_PROGRESS') {
                submitting = false;
                clearTimeout(retryTimer);
                retryTimer = setTimeout(function () { submit(auto); }, 1500);
                return;
            }
            submitting = false;
            $('xpSubmitOpen').disabled = false;
            if (res.error.code === 'ATTEMPT_PAUSED' && !$('xpExam').hidden) {
                pauseExam(pauseTimeFrom(res.error) || new Date(now() + PAUSE_POLL_MS));
            }
            if (pausedUntil) {
                heartbeat();
                return;
            }
            closeModal();
            if (res.error.code === 'REENTRY_REQUIRED') {
                lockForReentry();
                if (auto) {
                    setAlert(startErrors.ATTEMPT_EXPIRED + ' ติดต่ออาจารย์ผู้คุมสอบ');
                }
                return;
            }
            if (!auto && $('xpExam').hidden && resumeMode) {
                return;
            }
            offline(true, 'ส่งข้อสอบไม่สำเร็จ: ' + res.error.message + ' กดส่งข้อสอบอีกครั้ง');
            if (auto) {
                clearTimeout(retryTimer);
                retryTimer = setTimeout(function () { submit(true); }, RETRY_MS);
            }
        });
    }

    function finish(data, note) {
        finished = true;
        clearPause();
        clearInterval(tick);
        clearInterval(locationTimer);
        clearInterval(beatTimer);
        clearTimeout(retryTimer);
        releaseAwake();
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(function () { /* ออกแล้ว */ });
        }
        window.removeEventListener('beforeunload', guard);
        closeModal();
        $('xpLowTime').hidden = true;
        $('xpAway').hidden = true;
        ['pending', 'flags', 'at', 'consent', 'mode', 'submitKey', 'away'].forEach(function (k) { store(key(k), null); });
        var done = questions.filter(answered).length;
        var a = data && data.attempt ? data.attempt : attempt;
        $('xpDoneText').textContent = note || 'คำตอบของคุณถูกบันทึกและส่งให้อาจารย์เรียบร้อย';
        var facts = $('xpDoneFacts');
        facts.textContent = '';
        [
            ['ส่งเมื่อ', a && a.submitted_at ? timeText(parseSql(a.submitted_at)) : '—'],
            ['ตอบไป', questions.length ? done + ' จาก ' + questions.length + ' ข้อ' : '—'],
            ['รอบที่', String((a && a.attempt_no) || (attempt && attempt.attempt_no) || '—')]
        ].forEach(function (f) {
            var d = el('div');
            d.appendChild(el('dt', null, f[0]));
            d.appendChild(el('dd', null, f[1]));
            facts.appendChild(d);
        });
        $('xpTrail').lastElementChild.textContent = 'ส่งข้อสอบแล้ว';
        show('xpDone');
        window.scrollTo(0, 0);
        $('xpDone').focus({ preventScroll: true });
    }

    // ---------- หน้าต่าง ----------
    var openModalEl = null;
    var lastFocus = null;

    function openModal(id) {
        lastFocus = document.activeElement;
        openModalEl = $(id);
        openModalEl.classList.add('is-open');
        document.body.classList.add('modal-open');
        var first = openModalEl.querySelector('.modal__foot .btn--primary') || openModalEl.querySelector('button');
        if (first) {
            first.focus();
        }
    }

    function closeModal() {
        if (!openModalEl) {
            return;
        }
        openModalEl.classList.remove('is-open');
        document.body.classList.remove('modal-open');
        openModalEl = null;
        if (lastFocus && document.contains(lastFocus) && !lastFocus.closest('[hidden]')) {
            lastFocus.focus();
        }
    }

    document.addEventListener('click', function (e) {
        if (openModalEl && !openModalEl.hasAttribute('data-locked') && (e.target === openModalEl || e.target.closest('[data-close]'))) {
            closeModal();
        }
    });

    document.addEventListener('keydown', function (e) {
        if (!openModalEl) {
            return;
        }
        if (e.key === 'Escape') {
            if (!openModalEl.hasAttribute('data-locked')) {
                closeModal();
            }
            return;
        }
        if (e.key === 'Tab') {
            var items = Array.prototype.filter.call(openModalEl.querySelectorAll('button, [href], input, select, textarea'), function (x) { return !x.disabled && x.offsetParent !== null; });
            if (!items.length) {
                return;
            }
            var first = items[0];
            var last = items[items.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
    });

    loadTitle();
    boot();
    startHeartbeat();
})();
