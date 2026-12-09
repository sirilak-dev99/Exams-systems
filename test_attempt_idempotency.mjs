const CONFIG = {
  baseUrl: "http://localhost/code-exam-system-starter/code-exam-system/public",
  identifier: "student02@buu.ac.th",
  password: "123456",
  // ตั้ง attemptId เป็นตัวเลขถ้ามีรอบสอบ in_progress อยู่แล้ว; ถ้าเป็น null จะเริ่มรอบสอบใหม่จาก examId
  attemptId: null,
  // ใส่ id_exams ที่ status = 'published' และไม่มีเงื่อนไขบังคับรหัสเข้าสอบ/พิกัดซ้อน
  examId: 29,
  // ถ้าระบบบังคับรหัสเข้าสอบสำหรับ examId นี้ ให้ใส่รหัสที่ยังใช้งานได้; ถ้าไม่บังคับให้ปล่อยเป็น null
  accessCode: null,
  examQuestionId: null,
  optionId: null,
  answerConcurrency: 15,
  submitConcurrency: 10,
};

const cookieJar = new Map();

function storeCookies(res) {
  const rawList = typeof res.headers.getSetCookie === "function"
    ? res.headers.getSetCookie()
    : [];
  for (const line of rawList) {
    const firstPart = line.split(";")[0] || "";
    const eqIdx = firstPart.indexOf("=");
    if (eqIdx > 0) {
      const name = firstPart.slice(0, eqIdx).trim();
      const val = firstPart.slice(eqIdx + 1).trim();
      cookieJar.set(name, val);
    }
  }
}

function getCookieHeader() {
  return [...cookieJar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function apiRequest(method, path, body = null, extraHeaders = {}) {
  const started = performance.now();
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...extraHeaders,
  };
  const cookieStr = getCookieHeader();
  if (cookieStr) {
    headers.Cookie = cookieStr;
  }

  const res = await fetch(`${CONFIG.baseUrl}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  storeCookies(res);

  const elapsedMs = Math.round(performance.now() - started);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }

  return { status: res.status, elapsedMs, json };
}

function summarizeBatch(label, results) {
  const byStatus = {};
  const times = [];
  for (const r of results) {
    byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    times.push(r.elapsedMs);
  }
  times.sort((a, b) => a - b);
  const avg = Math.round(times.reduce((a, b) => a + b, 0) / Math.max(1, times.length));
  const p95 = times[Math.min(times.length - 1, Math.floor(times.length * 0.95))] || 0;

  console.log(`\n=== ${label} ===`);
  console.log("Status counts:", byStatus);
  console.log(`Latency (ms): avg=${avg}, p95=${p95}, max=${times[times.length - 1] || 0}`);
}

function assertCondition(condition, passMsg, failMsg, failures) {
  if (condition) {
    console.log(`[PASS] ${passMsg}`);
  } else {
    console.error(`[FAIL] ${failMsg}`);
    failures.push(failMsg);
  }
}

async function main() {
  const failures = [];

  // 1. Login
  const loginRes = await apiRequest("POST", "/login", {
    identifier: CONFIG.identifier,
    password: CONFIG.password,
  });
  console.log("Login status:", loginRes.status);
  if (loginRes.status !== 200) {
    console.error("Login failed:", loginRes.json);
    process.exit(1);
  }

  let attemptId = CONFIG.attemptId;
  let examQuestionId = CONFIG.examQuestionId;
  let optionId = CONFIG.optionId;

  // 2. Start attempt if needed
  if (!attemptId) {
    if (!CONFIG.examId) {
      console.error("กรุณาระบุ attemptId หรือ examId ใน CONFIG");
      process.exit(1);
    }
    const startBody = CONFIG.accessCode ? { access_code: CONFIG.accessCode } : {};
    const startRes = await apiRequest("POST", `/exams/${CONFIG.examId}/attempts/start`, startBody);
    console.log("Start attempt status:", startRes.status);
    if (![200, 201].includes(startRes.status)) {
      console.error("Start attempt failed:", startRes.json);
      process.exit(1);
    }
    const d = startRes.json?.data || {};
    attemptId = d.attempt?.id_attempts;
    const q0 = Array.isArray(d.questions) ? d.questions[0] : null;
    examQuestionId = examQuestionId || q0?.id_exam_questions;
    optionId = optionId || q0?.options?.[0]?.id_question_options;
  }

  console.log(`Target -> attemptId=${attemptId}, examQuestionId=${examQuestionId}, optionId=${optionId}`);
  assertCondition(Boolean(attemptId && examQuestionId), "ได้ attemptId และ examQuestionId ครบถ้วน", "ขาด attemptId หรือ examQuestionId", failures);

  // 3. Concurrent duplicate /answers with same Idempotency-Key & payload
  const ansKey = `load-ans-${Date.now()}`;
  const ansPayload = {
    exam_question_id: examQuestionId,
    selected_option_ids: optionId ? [optionId] : [],
    answer_text: null,
    save_mode: "manual_save",
    displayed_order: 1,
  };

  const ansBatch = await Promise.all(
    Array.from({ length: CONFIG.answerConcurrency }, () =>
      apiRequest("POST", `/attempts/${attemptId}/answers`, ansPayload, {
        "Idempotency-Key": ansKey,
      })
    )
  );
  summarizeBatch(`POST /attempts/${attemptId}/answers x${CONFIG.answerConcurrency} (Same Key)`, ansBatch);

  const okAnswers = ansBatch.filter((r) => r.status === 200 && r.json?.data);
  const uniqueDrafts = new Set(okAnswers.map((r) => String(r.json.data.draft_no)));
  const uniqueEvents = new Set(okAnswers.map((r) => String(r.json.data.event_id)));
  const no500Ans = ansBatch.every((r) => r.status < 500);

  console.log("Unique draft_no values:", [...uniqueDrafts]);
  console.log("Unique event_id values:", [...uniqueEvents]);

  assertCondition(no500Ans, "ไม่มี HTTP 500 ตอนยิง /answers พร้อมกัน", "พบ HTTP 500 ตอนยิง /answers พร้อมกัน", failures);
  assertCondition(okAnswers.length > 0 && uniqueDrafts.size === 1, "draft_no ไม่สร้างซ้ำ (เหลือค่าเดียว)", `พบ draft_no หลายค่า: ${[...uniqueDrafts].join(", ")}`, failures);
  assertCondition(okAnswers.length > 0 && uniqueEvents.size === 1, "event_id ไม่สร้างซ้ำ (เหลือค่าเดียว)", `พบ event_id หลายค่า: ${[...uniqueEvents].join(", ")}`, failures);

  // 4. Same Idempotency-Key with different payload -> expect 409
  const conflictRes = await apiRequest(
    "POST",
    `/attempts/${attemptId}/answers`,
    { ...ansPayload, answer_text: "modified-after-lock" },
    { "Idempotency-Key": ansKey }
  );
  console.log("Same key + different payload status:", conflictRes.status, conflictRes.json?.error?.code || "");
  assertCondition(
    conflictRes.status === 409 && conflictRes.json?.error?.code === "IDEMPOTENCY_KEY_CONFLICT",
    "ใช้คีย์เดิมกับ Payload ใหม่คืน 409 IDEMPOTENCY_KEY_CONFLICT",
    `ได้ผลลัพธ์ไม่ตรงคาด: status=${conflictRes.status}, code=${conflictRes.json?.error?.code}`,
    failures
  );

  // 5. Concurrent duplicate /submit with same Idempotency-Key
  const subKey = `load-sub-${Date.now()}`;
  const subBatch = await Promise.all(
    Array.from({ length: CONFIG.submitConcurrency }, () =>
      apiRequest("POST", `/attempts/${attemptId}/submit`, {}, {
        "Idempotency-Key": subKey,
      })
    )
  );
  summarizeBatch(`POST /attempts/${attemptId}/submit x${CONFIG.submitConcurrency} (Same Key)`, subBatch);

  const subStatuses = subBatch.map((r) => ({
    status: r.status,
    code: r.json?.error?.code || null,
    attemptStatus: r.json?.data?.attempt?.status || null,
    submittedAt: r.json?.data?.attempt?.submitted_at || null,
  }));
  console.log("Submit batch sample:", subStatuses.slice(0, 5));

  const no500Sub = subBatch.every((r) => r.status < 500);
  const okSubmits = subBatch.filter((r) => r.status === 200 && r.json?.data?.attempt);
  const uniqueSubTimes = new Set(okSubmits.map((r) => String(r.json.data.attempt.submitted_at || "")));

  assertCondition(no500Sub, "ไม่มี HTTP 500 ตอนยิง /submit พร้อมกัน", "พบ HTTP 500 ตอนยิง /submit พร้อมกัน", failures);
  assertCondition(okSubmits.length > 0, "มีคำขอ /submit ที่สำเร็จ (200) อย่างน้อย 1 คำขอ", "ไม่มีคำขอ /submit ใดได้ 200", failures);
  assertCondition(uniqueSubTimes.size <= 1, "submitted_at ของรอบสอบคงที่ ไม่ถูกอัปเดตซ้ำหลายเวลา", `พบ submitted_at หลายค่า: ${[...uniqueSubTimes].join(", ")}`, failures);

  console.log("\n=== SUMMARY PROOF ===");
  if (failures.length === 0) {
    console.log("ALL CHECKS PASSED: ระบบกันยิงซ้ำและรับคำขอพร้อมกันได้ตามคาด");
  } else {
    console.error(`FAILED CHECKS (${failures.length}):`, failures);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Script error:", err);
  process.exit(1);
});