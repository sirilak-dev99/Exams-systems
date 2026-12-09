const CONFIG = {
  baseUrl: "http://localhost/code-exam-system-starter/code-exam-system/public",
  identifier: "student02@buu.ac.th",
  password: "123456",
  attemptId: null,
  examId: 29, // ชุดข้อสอบเดิม (ยังเหลือโควตาให้เทสต์ได้)
  accessCode: null,
  answerConcurrency: 20, // ยิง /answers พร้อมกัน 20 คำขอ (คนละ Key ทั้งหมด)
  submitConcurrency: 10, // ยิง /submit พร้อมกัน 10 คำขอ (คนละ Key ทั้งหมด)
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
      cookieJar.set(firstPart.slice(0, eqIdx).trim(), firstPart.slice(eqIdx + 1).trim());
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
  if (cookieStr) headers.Cookie = cookieStr;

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
    json = { raw: text.slice(0, 300) };
  }

  return { status: res.status, elapsedMs, json };
}

function summarizeBatch(label, results) {
  const byStatus = {};
  const errorCodes = {};
  const times = [];

  for (const r of results) {
    byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    times.push(r.elapsedMs);
    if (r.status >= 400) {
      const code = r.json?.error?.code || `HTTP_${r.status}`;
      errorCodes[code] = (errorCodes[code] || 0) + 1;
    }
  }
  times.sort((a, b) => a - b);
  const avg = Math.round(times.reduce((a, b) => a + b, 0) / Math.max(1, times.length));
  const p95 = times[Math.min(times.length - 1, Math.floor(times.length * 0.95))] || 0;

  console.log(`\n=== ${label} ===`);
  console.log("Status counts:", byStatus);
  if (Object.keys(errorCodes).length > 0) {
    console.log("Error codes:", errorCodes);
  }
  console.log(`Latency (ms): avg=${avg}, p95=${p95}, max=${times[times.length - 1] || 0}`);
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

  // 2. Start Attempt
  let attemptId = CONFIG.attemptId;
  let examQuestionId = null;
  let options = [];

  if (!attemptId) {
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
    examQuestionId = q0?.id_exam_questions;
    options = Array.isArray(q0?.options) ? q0.options.map((o) => o.id_question_options) : [];
  }

  console.log(`Target -> attemptId=${attemptId}, examQuestionId=${examQuestionId}, options=${JSON.stringify(options)}`);

  // 3. ยิง /answers พร้อมกันแบบ "คนละ Idempotency-Key" (บังคับชนกันที่ DB จริง ๆ)
  const batchTs = Date.now();
  const ansBatch = await Promise.all(
    Array.from({ length: CONFIG.answerConcurrency }, (_, i) => {
      const optId = options.length > 0 ? options[i % options.length] : null;
      return apiRequest(
        "POST",
        `/attempts/${attemptId}/answers`,
        {
          exam_question_id: examQuestionId,
          selected_option_ids: optId ? [optId] : [],
          answer_text: null,
          save_mode: i % 2 === 0 ? "autosave" : "manual_save",
          displayed_order: 1,
        },
        { "Idempotency-Key": `stress-ans-${batchTs}-${i}` }
      );
    })
  );

  summarizeBatch(`POST /attempts/${attemptId}/answers x${CONFIG.answerConcurrency} (Unique Keys)`, ansBatch);

  const ans500 = ansBatch.filter((r) => r.status >= 500);
  if (ans500.length > 0) {
    failures.push(`พบ HTTP 500 ตอนยิง /answers พร้อมกัน จำนวน ${ans500.length} คำขอ`);
    console.error("Sample 500 (/answers):", ans500[0].json);
  } else {
    console.log("[PASS] ไม่มี HTTP 500 / Deadlock หลุดออกมาตอนยิง /answers พร้อมกัน");
  }

  // 4. ยิง /submit พร้อมกันแบบ "คนละ Idempotency-Key" (แย่งกันปิดรอบสอบ)
  const subBatch = await Promise.all(
    Array.from({ length: CONFIG.submitConcurrency }, (_, i) =>
      apiRequest(
        "POST",
        `/attempts/${attemptId}/submit`,
        {},
        { "Idempotency-Key": `stress-sub-${batchTs}-${i}` }
      )
    )
  );

  summarizeBatch(`POST /attempts/${attemptId}/submit x${CONFIG.submitConcurrency} (Unique Keys)`, subBatch);

  const sub200 = subBatch.filter((r) => r.status === 200);
  const sub409 = subBatch.filter((r) => r.status === 409 && r.json?.error?.code === "ATTEMPT_ALREADY_SUBMITTED");
  const sub500 = subBatch.filter((r) => r.status >= 500);

  if (sub500.length > 0) {
    failures.push(`พบ HTTP 500 ตอนยิง /submit พร้อมกัน จำนวน ${sub500.length} คำขอ`);
    console.error("Sample 500 (/submit):", sub500[0].json);
  } else {
    console.log("[PASS] ไม่มี HTTP 500 / Deadlock หลุดออกมาตอนยิง /submit พร้อมกัน");
  }

  if (sub200.length === 1 && sub409.length === CONFIG.submitConcurrency - 1) {
    console.log(`[PASS] ล็อกการส่งข้อสอบแม่นยำ: ชนะ 1 คำขอ (200), กันซ้ำได้ ${sub409.length} คำขอ (409)`);
  } else {
    failures.push(`ผลลัพธ์แย่งส่งข้อสอบผิดคาด: 200=${sub200.length}, 409=${sub409.length}, 500=${sub500.length}`);
  }

  console.log("\n=== DEADLOCK & LOAD SUMMARY ===");
  if (failures.length === 0) {
    console.log("ALL CHECKS PASSED: ระบบรับโหลดชนกันและคุม Row Lock ได้ดี ไม่มี Deadlock");
  } else {
    console.error("FAILED:", failures);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Script error:", err);
  process.exit(1);
});