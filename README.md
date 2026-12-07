# 퀴즈 입장 예제

학생이 **학번**과 **이름**을 넣고 퀴즈 사이트에 입장하는, 아주 간단한 웹 예제입니다.  
코드는 [GitHub](https://github.com)에 올린 뒤 [Railway](https://railway.com)에서 PostgreSQL과 연결해 배포하는 과정을 연습하기 위한 것입니다.

이 안내서는 **웹 브라우저만** 사용한다고 가정합니다. 맨 아래 부록에만 명령줄(CLI) 방법이 있습니다.

> 화면의 버튼 이름은 서비스가 개편되면 조금 달라질 수 있습니다. 비슷한 이름의 항목을 고르시면 됩니다.

## 이 예제가 하는 일

1. 학생이 첫 화면(`/`)에서 학번과 이름을 제출합니다.
2. 서버가 그 기록을 데이터베이스에 저장합니다. **같은 학번이 다시 입장하면** 이름을 고치고, 최근 입장 시각을 갱신하며, 입장 횟수를 1 늘립니다.
3. 학생은 퀴즈 페이지(`/quiz`)로 이동합니다. (예제 문제는 점수를 서버에 저장하지 않습니다.)
4. 교수(관리자)는 `/admin?key=키값` 에서 입장 목록을 봅니다. 페이지가 **5초마다** 서버에 목록을 다시 물어 보므로, 새로고침 버튼을 누르지 않아도 새 입장이 곧 나타납니다.

중요한 구분을 먼저 말씀드리면, “갱신”이 두 가지입니다.

| 무엇이 바뀌나 | 어떻게 반영되나 |
| --- | --- |
| **학생 입장 데이터** (새 학번, 이름 수정) | 데이터베이스가 한 곳의 진실입니다. 관리자 페이지가 5초마다 목록을 다시 가져옵니다. 코드를 다시 배포할 필요가 없습니다. |
| **프로그램 코드** (문구, 문제, 디자인) | GitHub 저장소에 커밋하면 Railway가 자동으로 다시 빌드·배포합니다. |

## 폴더 구조

저장소(또는 zip을 푼 폴더)의 **맨 위**가 아래와 같아야 합니다. `package.json`이 한 단계 안쪽 폴더에 들어가면 Railway가 프로젝트를 찾지 못합니다.

```
package.json          의존성과 시작 명령 (npm start)
package-lock.json     설치된 패키지 버전을 고정
server.js             서버(Express)와 데이터베이스 코드
README.md             이 안내서
public/
  index.html          입장 화면
  quiz.html           퀴즈 화면
  admin.html          관리자 목록 화면
  style.css           공통 스타일
```

`node_modules` 폴더가 있다면 **올리지 마세요.** Railway와 다른 컴퓨터에서 `npm install`로 다시 만들어집니다.

`.gitignore` 파일이 있을 수 있습니다. GitHub 웹 업로더는 점(`.`)으로 시작하는 파일을 건너뛰기도 합니다. 이 예제는 그런 파일이 없어도 배포됩니다.

## 로컬에서 실행하기

컴퓨터에 [Node.js](https://nodejs.org) 18 이상이 있으면 됩니다. 이 폴더에서:

```bash
npm install
npm start
```

브라우저에서 http://localhost:3000 을 엽니다.  
관리자 화면은 http://localhost:3000/admin?key=demo1234 입니다.

`DATABASE_URL`을 넣지 않으면 **메모리 저장소**로 실행됩니다. 터미널에 경고가 나오고, 서버를 끄면 입장 기록이 사라집니다. 로컬에서만 미리 보기에 충분합니다.

PostgreSQL이 이미 있다면 연결 문자열을 넣고 실행합니다.

```bash
# macOS / Linux 예시
DATABASE_URL="postgres://사용자:비밀번호@localhost:5432/데이터베이스이름" npm start
```

Windows 명령 프롬프트에서는 같은 값을 시스템 환경 변수로 설정한 뒤 `npm start`를 실행하면 됩니다.

서버는 `PORT` 환경 변수가 있으면 그 포트를, 없으면 3000번을 사용합니다.  
상태 확인 주소는 http://localhost:3000/health 입니다.

## GitHub에 올리기 (웹 브라우저)

1. 브라우저에서 [https://github.com](https://github.com)에 로그인합니다.
2. 오른쪽 위 **+** → **New repository**를 고릅니다.
3. Repository name(저장소 이름)을 넣습니다. 예: `quiz-entry-example`.
4. Public 또는 Private를 고릅니다. **Add a README file**은 켜지 않은 채로 두어도 됩니다. (이미 이 안내서가 있습니다.)
5. **Create repository**를 누릅니다.
6. 빈 저장소 화면에 **uploading an existing file**(기존 파일 업로드) 링크가 있습니다. 그 링크를 누릅니다.
7. zip을 풀었다면, **바깥 폴더 전체를 한 덩어리로 넣지 말고** 그 안의 파일들을 올립니다.
   - 올릴 것: `package.json`, `package-lock.json`, `server.js`, `README.md`, `public` 폴더
   - 올리지 말 것: `node_modules` 폴더, `.git` 폴더
8. 드래그 앤 드롭으로 넣은 뒤, 저장소 파일 목록의 **맨 위에 `package.json`이 보이는지** 확인합니다.
9. 커밋 메시지를 적고 **Commit changes**를 누릅니다.

이후 수정은 두 가지 모두 가능합니다.

- 파일 오른쪽의 연필(Edit) 아이콘으로 고친 뒤 커밋합니다.
- **Add file** → **Upload files**로 같은 이름 파일을 다시 올리면 덮어씁니다.

GitHub에 커밋이 생길 때마다, 아래 Railway 연결이 되어 있으면 **자동으로 다시 배포**됩니다. 웹에서 수정해도 커밋이므로 마찬가지입니다.

## Railway에 배포하기 (웹 브라우저)

배포에 필요한 값만 먼저 정리합니다.

| 항목 | 값 |
| --- | --- |
| 시작 명령 | `npm start` (보통 Railway가 `package.json`을 보고 자동으로 사용합니다) |
| `DATABASE_URL` | Postgres 서비스의 `DATABASE_URL`을 **참조 변수**로 연결 |
| `ADMIN_KEY` | 관리자 페이지 키. 직접 정하세요. 넣지 않으면 데모 기본값 `demo1234`가 쓰입니다. |
| `PORT` | **직접 넣지 마세요.** Railway가 자동으로 넣습니다. |

단계:

1. 브라우저에서 [https://railway.com](https://railway.com) (또는 [https://railway.app](https://railway.app), 한쪽에서 다른 쪽으로 이동할 수 있습니다)을 엽니다.
2. **Login** / **Login with GitHub**으로 GitHub 계정으로 로그인합니다. 처음이면 Railway GitHub App이 저장소에 접근할 권한을 요청합니다. **이 예제 저장소를 포함해** 허용해 주세요. (All repositories, 또는 Only select repositories에서 이 저장소만 선택)
3. **New Project**를 누른 뒤 **Deploy from GitHub repo**(또는 **GitHub repo**)를 고르고, 방금 만든 저장소를 선택합니다.
4. **Deploy Now**로 바로 배포해도 됩니다. 데이터베이스를 아직 넣지 않았다면, 앱은 메모리 모드로 뜰 수 있고 재배포 때 기록이 사라집니다. 아래 5–7을 이어서 하는 편이 좋습니다.
5. 프로젝트 화면(캔버스)에서 **+ New**(또는 **Create**) → **Database** → **PostgreSQL**(또는 **Add PostgreSQL**)을 고릅니다. Postgres 서비스가 하나 더 생깁니다.
6. **앱 서비스**(저장소 이름이 붙은 쪽, Postgres가 아닌 쪽)를 클릭하고 **Variables** 탭으로 갑니다.
   - `DATABASE_URL`을 추가합니다. 값을 직접 붙여 넣기보다 **참조 변수(Add Reference / Add Reference Variable)** 로 Postgres 서비스의 `DATABASE_URL`을 고르세요.  
     직접 적을 때의 형식은 보통 다음과 같습니다. (서비스 이름이 `Postgres`일 때)
     ```
     DATABASE_URL=${{Postgres.DATABASE_URL}}
     ```
     서비스 이름이 다르면 `Postgres` 자리만 그 이름에 맞추면 됩니다.
   - 같은 탭에서 `ADMIN_KEY`도 추가하고, 본인만 아는 값으로 넣습니다.
7. 변수를 나중에 넣었다면 **Redeploy**(다시 배포)가 필요할 수 있습니다. 새 변수는 다음 배포부터 적용됩니다.
8. 다시 앱 서비스를 클릭하고 **Settings** → **Networking**(또는 Public Networking)에서 **Generate Domain**을 누릅니다. `….railway.app` 주소가 생깁니다.
9. 그 주소를 열어 입장 화면을 확인하고, `https://생성된주소/admin?key=설정한키` 로 관리자 화면을 엽니다.
10. Postgres 서비스를 클릭하면 연결 정보와 함께, 최근 화면에서는 테이블 행을 보는 **Data** 탭이 있습니다. `entries` 테이블에 학번·이름이 쌓이는지 여기서도 볼 수 있습니다. (탭 이름은 조금 달라질 수 있습니다.)

이제 학생이 폼을 제출할 때마다 PostgreSQL의 `entries` 표가 갱신되고, 관리자 페이지는 배포를 다시 하지 않아도 목록을 새로 가져옵니다.  
GitHub에서 코드를 고쳐 커밋하면 Railway가 새 버전을 자동 배포합니다.

로컬에서 잘 되었는데 Railway에서만 실패하면, 앱 서비스의 **Deployments** → 로그에서 `DATABASE_URL`, 시작 오류, 포트 메시지를 먼저 보시면 됩니다. `/health` 주소를 열었을 때 `"mode":"postgres"`이면 데이터베이스에 연결된 것입니다. `"memory"`이면 `DATABASE_URL`이 아직 앱에 전달되지 않은 상태입니다.

## “데이터가 바뀌면 계속 갱신”되는 원리

- **데이터베이스가 유일한 저장소입니다.** 입장 API(`POST /api/enter`)는 메모리에만 쌓아 두지 않고(배포 시) PostgreSQL에 바로 저장합니다. 같은 학번은 `INSERT … ON CONFLICT … DO UPDATE`(upsert)로 횟수와 시각을 갱신합니다.
- **관리자 페이지는 5초마다** `GET /api/entries?key=…`를 호출해 표를 다시 그립니다. 그래서 교수가 브라우저를 열어 두면 새 입장이 곧 보입니다. 웹소켓 같은 복잡한 장치는 쓰지 않습니다.
- GitHub와 Railway의 연결은 **코드 배포**를 자동화할 뿐, 학생 데이터를 복사하는 과정이 아닙니다. 데이터는 Railway Postgres에 남습니다.

## 실제 수업에서 쓸 때의 주의 (보안·개인정보)

이 예제는 수업 배포 연습을 위한 **데모**입니다. 그대로 실제 출석·시험에 쓰지 마세요.

- 관리자 키(`ADMIN_KEY`)가 주소창(`?key=`)에 보이므로, 브라우저 기록·로그·화면 공유에 남을 수 있습니다. 기본값 `demo1234`는 누구나 아는 값입니다.
- 입장 주소만 알면 다른 학번을 입력할 수 있고, 요청 횟수 제한도 없습니다.
- 학번과 이름은 개인정보에 해당할 수 있습니다. 수업용 시스템을 만들 때는 소속 기관의 규정, 로그인(예: 학교 LMS), 더 강한 관리자 인증, 백업·보관 기간을 따로 설계해야 합니다.
- Railway의 공개 주소는 HTTPS를 제공합니다. 그래도 비밀 값을 URL에 넣는 방식은 수업용으로 부족합니다.

## 부록: 명령줄로 GitHub에 올리는 방법 (선택)

웹 업로드를 쓰시면 이 절은 건너뛰셔도 됩니다. Git과 [GitHub CLI](https://cli.github.com/)(`gh`)가 설치되어 있을 때만 해당합니다.

```bash
cd quiz-entry-example
git init -b main
git add package.json package-lock.json server.js README.md public
git commit -m "퀴즈 입장 예제 추가"
gh repo create quiz-entry-example --source=. --public --push
```

`gh` 없이 웹에서 빈 저장소만 만든 뒤, 저장소 페이지에 나오는 `git remote add` / `git push` 안내를 따라도 됩니다.

---

시작 명령은 `npm start`입니다. 질문이나 오류 로그가 있으면 그 내용을 함께 보시면 원인 찾기가 쉽습니다.
