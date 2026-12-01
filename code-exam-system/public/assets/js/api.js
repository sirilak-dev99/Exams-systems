(function () {
    'use strict';

    // ---------- ค่าพื้นฐาน ----------
    function meta(name) {
        var el = document.querySelector('meta[name="' + name + '"]');
        return el ? el.getAttribute('content') || '' : '';
    }

    var baseUrl = meta('app-url').replace(/\/+$/, '');
    var permissions = meta('permissions').split(/\s+/).filter(Boolean);

    // ---------- ข้อความ error ----------
    var statusMessages = {
        401: 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง',
        403: 'บัญชีของคุณไม่มีสิทธิ์ทำรายการนี้',
        404: 'ไม่พบข้อมูลที่ต้องการ',
        409: 'ข้อมูลซ้ำกับที่มีอยู่ในระบบ',
        419: 'หน้านี้หมดอายุ กรุณารีเฟรชแล้วลองใหม่',
        422: 'กรุณากรอกข้อมูลให้ครบถ้วนและถูกต้อง'
    };

    function makeError(status, code, message, details) {
        return {
            code: code || 'HTTP_' + status,
            message: message || statusMessages[status] || 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง',
            details: details || null
        };
    }

    var unauthorized = null;

    // ---------- ส่งคำขอ ----------
    function request(method, path, body) {
        var headers = {
            'Accept': 'application/json',
            'X-Requested-With': 'XMLHttpRequest'
        };
        var options = { method: method, headers: headers, credentials: 'same-origin' };

        if (body instanceof FormData) {
            body.append('_csrf', meta('csrf-token'));
            options.body = body;
        } else if (body !== undefined && method !== 'GET') {
            var payload = Object.assign({}, body, { _csrf: meta('csrf-token') });
            headers['Content-Type'] = 'application/json; charset=utf-8';
            options.body = JSON.stringify(payload);
        }

        return fetch(baseUrl + path, options)
            .then(function (res) {
                return res.text().then(function (text) {
                    var json = null;
                    try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }

                    if (res.status === 401 && path !== '/login') {
                        if (unauthorized) {
                            unauthorized();
                        } else {
                            window.location.href = baseUrl + '/login';
                        }
                    }

                    if (json && typeof json === 'object' && 'data' in json) {
                        var err = json.error
                            ? makeError(res.status, json.error.code, json.error.message, json.error.details)
                            : (res.ok ? null : makeError(res.status));
                        return { ok: res.ok && !err, status: res.status, data: json.data, error: err };
                    }

                    return {
                        ok: false,
                        status: res.status,
                        data: null,
                        error: makeError(res.status, res.ok ? 'INVALID_RESPONSE' : null, res.ok ? 'รูปแบบข้อมูลจากเซิร์ฟเวอร์ไม่ถูกต้อง' : null)
                    };
                });
            })
            .catch(function () {
                return { ok: false, status: 0, data: null, error: makeError(0, 'NETWORK_ERROR', 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต') };
            });
    }

    // ---------- ใช้งาน ----------
    window.Api = {
        url: function (path) { return baseUrl + path; },
        can: function (code) { return permissions.indexOf(code) !== -1; },
        get: function (path) { return request('GET', path); },
        post: function (path, body) { return request('POST', path, body || {}); },
        upload: function (path, formData) { return request('POST', path, formData); },
        remove: function (path) { return request('POST', path + '/delete', {}); },
        onUnauthorized: function (fn) { unauthorized = fn; }
    };

    // ---------- แจ้งเตือนชั่วคราว ----------
    var toastZone = null;

    function zone() {
        if (!toastZone) {
            toastZone = document.createElement('div');
            toastZone.className = 'toast-zone';
            toastZone.setAttribute('role', 'status');
            toastZone.setAttribute('aria-live', 'polite');
            document.body.appendChild(toastZone);
        }
        return toastZone;
    }

    if (document.body) {
        zone();
    } else {
        document.addEventListener('DOMContentLoaded', zone);
    }

    var toastIcons = {
        success: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
        danger: '<path d="M12 7v6"/><path d="M12 17h.01"/>',
        info: '<path d="M12 11v6"/><path d="M12 7h.01"/>'
    };

    window.UI = {
        toast: function (text, kind) {
            var box = zone();
            var type = toastIcons[kind] ? kind : 'success';
            var ms = Math.min(9000, 4000 + String(text).length * 45);
            var item = document.createElement('div');
            item.className = 'toast toast--' + type;
            item.innerHTML = '<span class="toast__icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' + toastIcons[type] + '</svg></span>'
                + '<p class="toast__text"></p>'
                + '<button class="toast__close" type="button" aria-label="ปิดการแจ้งเตือน">✕</button>'
                + '<span class="toast__timer" aria-hidden="true"></span>';
            item.querySelector('.toast__text').textContent = text;
            item.querySelector('.toast__timer').style.animationDuration = ms + 'ms';
            var hide = function () {
                if (item.classList.contains('is-leaving')) {
                    return;
                }
                item.classList.add('is-leaving');
                setTimeout(function () { item.remove(); }, 220);
            };
            item.querySelector('.toast__timer').addEventListener('animationend', hide);
            item.querySelector('.toast__close').addEventListener('click', hide);
            Array.prototype.forEach.call(box.querySelectorAll('.toast__text'), function (old) {
                if (old.textContent === String(text)) {
                    old.parentNode.remove();
                }
            });
            while (box.children.length >= 3) {
                box.firstChild.remove();
            }
            box.appendChild(item);
        }
    };

    // ---------- ออกจากระบบ ----------
    document.addEventListener('submit', function (e) {
        var form = e.target.closest('form[data-logout]');
        if (!form) {
            return;
        }
        e.preventDefault();
        var btn = form.querySelector('button[type="submit"]');
        if (btn) {
            btn.disabled = true;
            btn.setAttribute('aria-busy', 'true');
        }
        request('POST', '/logout', {}).then(function (res) {
            if (res.ok || res.status === 401) {
                window.location.replace(baseUrl + '/login');
                return;
            }
            if (btn) {
                btn.disabled = false;
                btn.removeAttribute('aria-busy');
            }
            window.alert('ออกจากระบบไม่สำเร็จ: ' + res.error.message);
        });
    });
})();
