(function () {
    'use strict';

    var root = document.getElementById('adminRoles');
    if (!window.Api || !window.VueKit || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var roleInfo = JSON.parse(root.dataset.roles || '{}');
    var groups = JSON.parse(root.dataset.groups || '{}');
    var LOCKED = { admin: ['user.manage'] };

    function label(name) {
        return roleInfo[name] ? roleInfo[name][0] : name;
    }

    function groupOf(code) {
        return Object.keys(groups).filter(function (k) { return groups[k][code] !== undefined; })[0] || 'อื่น ๆ';
    }

    function sameSet(a, b) {
        return a.slice().sort().join(',') === b.slice().sort().join(',');
    }

    // ---------- บทบาทและสิทธิ์ (Vue) ----------
    var vm = VueKit.mount(root, {
        name: 'admin-roles',
        data: function () {
            return { roleInfo: roleInfo, roles: [], permissions: [], saved: {}, draft: {}, error: '', saving: false };
        },
        computed: {
            matrix: function () {
                var perms = this.permissions;
                return Object.keys(groups).concat(['อื่น ๆ']).map(function (g) {
                    return {
                        name: g,
                        perms: perms.filter(function (p) { return groupOf(p.code) === g; }).map(function (p) {
                            return Object.assign({}, p, { _label: (groups[g] && groups[g][p.code]) || p.description || p.code });
                        })
                    };
                }).filter(function (g) { return g.perms.length; });
            },
            changed: function () {
                var self = this;
                return this.roles.filter(function (role) { return !sameSet(self.draft[role.id_roles] || [], self.saved[role.id_roles] || []); });
            },
            changedNames: function () {
                return this.changed.map(function (r) { return label(r.name); }).join(', ');
            },
            changeCount: function () {
                var self = this;
                var n = 0;
                this.roles.forEach(function (role) {
                    self.permissions.forEach(function (p) {
                        if (self.isChanged(role, p)) {
                            n++;
                        }
                    });
                });
                return n;
            }
        },
        methods: {
            label: label,
            has: function (map, role, p) {
                return (map[role.id_roles] || []).indexOf(Number(p.id_permissions)) !== -1;
            },
            isChanged: function (role, p) {
                return this.has(this.draft, role, p) !== this.has(this.saved, role, p);
            },
            isLocked: function (role, p) {
                return (LOCKED[role.name] || []).indexOf(p.code) !== -1;
            },
            toggle: function (role, p, on) {
                var list = this.draft[role.id_roles];
                var id = Number(p.id_permissions);
                var at = list.indexOf(id);
                if (on && at === -1) {
                    list.push(id);
                } else if (!on && at !== -1) {
                    list.splice(at, 1);
                }
            },
            reset: function () {
                this.draft = JSON.parse(JSON.stringify(this.saved));
            },
            load: function () {
                var self = this;
                return Promise.all([Api.get('/api/admin/roles'), Api.get('/api/admin/permissions')]).then(function (r) {
                    if (!r[0].ok || !r[1].ok) {
                        self.error = (r[0].ok ? r[1] : r[0]).error.message;
                        return;
                    }
                    self.error = '';
                    self.roles = r[0].data.roles || [];
                    self.permissions = r[1].data.permissions || [];
                    var saved = {};
                    self.roles.forEach(function (role) {
                        saved[role.id_roles] = (role.permissions || []).map(function (p) { return Number(p.id_permissions); });
                    });
                    self.saved = saved;
                    self.reset();
                });
            },
            save: function () {
                var self = this;
                var changed = this.changed;
                if (!changed.length) {
                    return;
                }
                UI.confirm({
                    title: 'บันทึกสิทธิ์ใหม่?',
                    text: 'มีผลกับผู้ใช้ทุกคนใน ' + changed.map(function (r) { return label(r.name) + ' (' + (r.user_count || 0) + ' คน)'; }).join(', ') + ' ตั้งแต่การใช้งานครั้งถัดไป',
                    ok: 'บันทึกสิทธิ์'
                }).then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    self.saving = true;
                    changed.reduce(function (p, role) {
                        return p.then(function (fail) {
                            if (fail) {
                                return fail;
                            }
                            return Api.post('/api/admin/roles/' + encodeURIComponent(role.id_roles) + '/permissions', { permission_ids: self.draft[role.id_roles] }).then(function (res) {
                                return res.ok ? null : label(role.name) + ': ' + res.error.message;
                            });
                        });
                    }, Promise.resolve(null)).then(function (fail) {
                        self.saving = false;
                        if (!fail) {
                            UI.toast('บันทึกสิทธิ์แล้ว');
                        }
                        self.load().then(function () {
                            if (fail) {
                                self.error = 'บันทึกไม่สำเร็จ · ' + fail;
                            }
                        });
                    });
                });
            }
        },
        mounted: function () {
            this.load();
        }
    });

    window.addEventListener('beforeunload', function (e) {
        if (vm && vm.changed.length) {
            e.preventDefault();
            e.returnValue = '';
        }
    });
})();
