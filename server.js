'use strict';

// =============================================================================
// 퀴즈 입장 예제 서버
// -----------------------------------------------------------------------------
// 학생이 학번과 이름을 입력하면 입장 기록을 저장하고, 퀴즈 페이지로 보냅니다.
// 교수(관리자)는 /admin 페이지에서 입장 목록을 5초마다 자동으로 새로 볼 수 있습니다.
//
// 데이터 저장 위치
//   - 환경 변수 DATABASE_URL 이 있으면 PostgreSQL (Railway에서 이 방식을 씁니다)
//   - 없으면 메모리 (로컬에서 DB 없이 바로 실행해 보기 위함, 서버를 끄면 사라집니다)
//
// 실행:  npm start
// 포트:  process.env.PORT 또는 3000  (Railway는 PORT를 자동으로 넣어 줍니다)
// =============================================================================

const path = require('path');
const express = require('express');
const { Pool } = require('pg');

const PORT = Number(process.env.PORT) || 3000;
// 관리자 페이지 보호용 키. 데모 기본값은 demo1234 입니다. 실제 수업에서는 꼭 바꾸세요.
const ADMIN_KEY = process.env.ADMIN_KEY || 'demo1234';
const DATABASE_URL = process.env.DATABASE_URL || '';

const app = express();

// JSON 본문(fetch)과 HTML 폼 제출(application/x-www-form-urlencoded)을 모두 받습니다.
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// public/ 폴더의 CSS·HTML을 그대로 제공합니다. (/, /style.css 등)
app.use(express.static(path.join(__dirname, 'public')));

// -----------------------------------------------------------------------------
// 입력값 검사 (서버에서도 반드시 검사합니다. 브라우저 검사만 믿으면 안 됩니다.)
//   학번: 숫자만, 4~12자
//   이름: 필수, 앞뒤 공백 제거 후 1~20자
// -----------------------------------------------------------------------------
function validateEntry(studentId, name) {
  const sid = String(studentId ?? '').trim();
  const nm = String(name ?? '').trim();

  if (!/^\d{4,12}$/.test(sid)) {
    return { ok: false, error: '학번은 숫자만 사용해 4~12자리로 입력해 주세요.' };
  }
  if (!nm) {
    return { ok: false, error: '이름을 입력해 주세요.' };
  }
  if (nm.length > 20) {
    return { ok: false, error: '이름은 최대 20자까지 입력할 수 있습니다.' };
  }
  return { ok: true, student_id: sid, name: nm };
}

// 저장된 시각을 한국 시간(Asia/Seoul) 문자열로 보여 줍니다.
function formatKst(dateLike) {
  const d = dateLike instanceof Date ? dateLike : new Date(dateLike);
  return d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
}

function decorate(row) {
  return {
    student_id: row.student_id,
    name: row.name,
    entry_count: Number(row.entry_count),
    entered_at: row.entered_at instanceof Date ? row.entered_at.toISOString() : row.entered_at,
    entered_at_kst: formatKst(row.entered_at),
  };
}

// -----------------------------------------------------------------------------
// PostgreSQL 연결
// Railway 내부 주소(*.railway.internal)는 SSL이 필요 없고,
// 공개 프록시 주소는 보통 SSL이 필요합니다. 실패하면 반대로 한 번 더 시도합니다.
// -----------------------------------------------------------------------------
function preferredSsl(databaseUrl) {
  if (/sslmode=disable/i.test(databaseUrl)) return false;
  if (/sslmode=require|sslmode=verify|sslmode=prefer/i.test(databaseUrl)) {
    return { rejectUnauthorized: false };
  }
  // 내부 네트워크·로컬은 SSL 없이, 그 밖(공개 호스트)은 SSL을 먼저 시도합니다.
  const internal = /railway\.internal/i.test(databaseUrl);
  const local = /localhost|127\.0\.0\.1/i.test(databaseUrl);
  if (internal || local) return false;
  return { rejectUnauthorized: false };
}

async function connectPostgres(databaseUrl) {
  const first = preferredSsl(databaseUrl);
  const attempts = first === false
    ? [false, { rejectUnauthorized: false }]
    : [{ rejectUnauthorized: false }, false];

  let lastError;
  for (const ssl of attempts) {
    const pool = new Pool({
      connectionString: databaseUrl,
      ssl,
      max: 5, // 데모용으로 연결 수를 작게 유지합니다.
    });
    try {
      const client = await pool.connect();
      client.release();
      console.log(ssl ? '[db] PostgreSQL 연결 성공 (SSL)' : '[db] PostgreSQL 연결 성공 (SSL 없음)');
      return pool;
    } catch (err) {
      lastError = err;
      console.warn('[db] 연결 실패, SSL 설정을 바꿔 다시 시도합니다:', err.message);
      await pool.end().catch(() => {});
    }
  }
  throw lastError;
}

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS entries (
    student_id  TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    entry_count INTEGER NOT NULL DEFAULT 1,
    entered_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`;

const UPSERT_SQL = `
  INSERT INTO entries (student_id, name, entry_count, entered_at)
  VALUES ($1, $2, 1, NOW())
  ON CONFLICT (student_id) DO UPDATE SET
    name        = EXCLUDED.name,
    entry_count = entries.entry_count + 1,
    entered_at  = NOW()
  RETURNING student_id, name, entry_count, entered_at
`;

const LIST_SQL = `
  SELECT student_id, name, entry_count, entered_at
  FROM entries
  ORDER BY entered_at DESC
`;

const GET_SQL = `
  SELECT student_id, name, entry_count, entered_at
  FROM entries
  WHERE student_id = $1
`;

// -----------------------------------------------------------------------------
// 저장소: Postgres 또는 메모리. 바깥에서 쓰는 함수 이름은 같습니다.
// -----------------------------------------------------------------------------
function createMemoryStore() {
  // key = 학번, value = { student_id, name, entry_count, entered_at }
  const map = new Map();

  return {
    mode: 'memory',
    async upsert(student_id, name) {
      const prev = map.get(student_id);
      const row = {
        student_id,
        name,
        entry_count: prev ? prev.entry_count + 1 : 1,
        entered_at: new Date(),
      };
      map.set(student_id, row);
      return row;
    },
    async list() {
      return [...map.values()].sort((a, b) => b.entered_at - a.entered_at);
    },
    async get(student_id) {
      return map.get(student_id) || null;
    },
  };
}

function createPostgresStore(pool) {
  return {
    mode: 'postgres',
    async upsert(student_id, name) {
      const result = await pool.query(UPSERT_SQL, [student_id, name]);
      return result.rows[0];
    },
    async list() {
      const result = await pool.query(LIST_SQL);
      return result.rows;
    },
    async get(student_id) {
      const result = await pool.query(GET_SQL, [student_id]);
      return result.rows[0] || null;
    },
  };
}

let store;
let pool = null;

async function initStore() {
  if (!DATABASE_URL) {
    console.warn('[db] DATABASE_URL이 없습니다. 메모리 저장소로 실행합니다.');
    console.warn('[db] 이 모드는 서버를 재시작하면 입장 기록이 모두 사라집니다.');
    store = createMemoryStore();
    return;
  }

  pool = await connectPostgres(DATABASE_URL);
  await pool.query(CREATE_TABLE_SQL);
  console.log('[db] entries 테이블을 확인(없으면 생성)했습니다.');
  store = createPostgresStore(pool);
}

// -----------------------------------------------------------------------------
// 관리자 키 확인. 쿼리 문자열 ?key=... 로 받습니다.
// (주소창에 키가 보이므로 데모용입니다. 실제 수업용 보안이 아닙니다.)
// -----------------------------------------------------------------------------
function requireAdmin(req, res, next) {
  const key = req.query.key;
  if (key !== ADMIN_KEY) {
    if (req.path.startsWith('/api/')) {
      return res.status(401).json({ error: '관리자 키가 올바르지 않습니다.' });
    }
    return res
      .status(401)
      .type('html')
      .send(`<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>관리자 키 필요</title><link rel="stylesheet" href="/style.css"></head>
<body><main class="card">
  <h1>관리자 키가 필요합니다</h1>
  <p>주소 끝에 <code>?key=키값</code>을 붙여 주세요. 데모 기본 키는 <code>demo1234</code>입니다.</p>
  <p class="note">이 보호 방식은 예제용입니다. 실제 수업에서는 사용하지 마세요.</p>
  <p><a href="/admin?key=demo1234">데모 키로 열어 보기</a></p>
</main></body></html>`);
  }
  next();
}

// -----------------------------------------------------------------------------
// 페이지 경로
// -----------------------------------------------------------------------------
app.get('/quiz', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'quiz.html'));
});

app.get('/admin', requireAdmin, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// -----------------------------------------------------------------------------
// API
// -----------------------------------------------------------------------------

// 배포·상태 확인용. Railway가 잘 떠 있는지 볼 때 이 주소를 열어도 됩니다.
app.get('/health', (req, res) => {
  res.json({ ok: true, mode: store ? store.mode : 'starting' });
});

// 입장: 같은 학번이 다시 들어오면 이름·시각을 갱신하고 횟수를 1 늘립니다 (upsert).
app.post('/api/enter', async (req, res) => {
  const body = req.body || {};
  const checked = validateEntry(body.student_id, body.name);
  if (!checked.ok) {
    if (req.is('application/json')) {
      return res.status(400).json({ error: checked.error });
    }
    return res.status(400).type('html').send(`<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>입력 오류</title><link rel="stylesheet" href="/style.css"></head>
<body><main class="card"><h1>입력 오류</h1><p>${checked.error}</p>
<p><a href="/">돌아가기</a></p></main></body></html>`);
  }

  try {
    const row = await store.upsert(checked.student_id, checked.name);
    const entry = decorate(row);

    // fetch(JSON)로 온 요청은 JSON으로, HTML 폼으로 온 요청은 퀴즈 페이지로 보냅니다.
    if (req.is('application/json')) {
      return res.json(entry);
    }
    return res.redirect(303, '/quiz?sid=' + encodeURIComponent(entry.student_id));
  } catch (err) {
    console.error('[api] 입장 저장 실패:', err);
    return res.status(500).json({ error: '입장 정보를 저장하지 못했습니다.' });
  }
});

// 한 학생의 입장 정보 (퀴즈 환영 문구에 이름을 넣기 위해 사용)
app.get('/api/entry/:studentId', async (req, res) => {
  try {
    const row = await store.get(String(req.params.studentId).trim());
    if (!row) return res.status(404).json({ error: '입장 기록을 찾을 수 없습니다.' });
    return res.json(decorate(row));
  } catch (err) {
    console.error('[api] 조회 실패:', err);
    return res.status(500).json({ error: '조회에 실패했습니다.' });
  }
});

// 관리자용 전체 목록. 반드시 ?key=... 가 맞아야 합니다.
app.get('/api/entries', requireAdmin, async (req, res) => {
  try {
    const rows = await store.list();
    return res.json({ entries: rows.map(decorate) });
  } catch (err) {
    console.error('[api] 목록 조회 실패:', err);
    return res.status(500).json({ error: '목록을 불러오지 못했습니다.' });
  }
});

// -----------------------------------------------------------------------------
// 시작
// -----------------------------------------------------------------------------
initStore()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[server] http://localhost:${PORT} 에서 실행 중 (저장소: ${store.mode})`);
      console.log(`[server] 관리자 페이지: http://localhost:${PORT}/admin?key=${ADMIN_KEY}`);
    });
  })
  .catch((err) => {
    console.error('[db] 시작에 실패했습니다. DATABASE_URL과 네트워크를 확인해 주세요.');
    console.error(err);
    process.exit(1);
  });

// Railway가 재배포할 때 연결을 깔끔히 닫기 위함입니다.
async function shutdown() {
  if (pool) {
    try { await pool.end(); } catch (_) { /* ignore */ }
  }
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
