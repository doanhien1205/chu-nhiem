<div align="center">

<img src="docs/media/icon.png" width="112" alt="Sổ chủ nhiệm icon" />

# Sổ chủ nhiệm · Homeroom Teacher's Book

**The class register a Vietnamese homeroom teacher actually needs: grades computed exactly as Circular 22/2021 says, a 3D classroom where every student sits in their real seat, a class fund ledger, a digital paper trail — and a portal where parents check on their own child.**

[![CI](https://img.shields.io/github/actions/workflow/status/doanhien1205/chu-nhiem/ci.yml?branch=main&style=for-the-badge&label=build&labelColor=0f1626)](https://github.com/doanhien1205/chu-nhiem/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/doanhien1205/chu-nhiem?style=for-the-badge&color=3363f5&labelColor=0f1626)](https://github.com/doanhien1205/chu-nhiem/releases)
[![License](https://img.shields.io/github/license/doanhien1205/chu-nhiem?style=for-the-badge&color=3363f5&labelColor=0f1626)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-401_passing-3363f5?style=for-the-badge&labelColor=0f1626)](#-quality)

[![Stars](https://img.shields.io/github/stars/doanhien1205/chu-nhiem?style=for-the-badge&logo=github&color=3363f5&labelColor=0f1626)](https://github.com/doanhien1205/chu-nhiem/stargazers)
[![Forks](https://img.shields.io/github/forks/doanhien1205/chu-nhiem?style=for-the-badge&logo=github&color=3363f5&labelColor=0f1626)](https://github.com/doanhien1205/chu-nhiem/network/members)
[![Last commit](https://img.shields.io/github/last-commit/doanhien1205/chu-nhiem?style=for-the-badge&color=3363f5&labelColor=0f1626)](https://github.com/doanhien1205/chu-nhiem/commits/main)
[![Issues](https://img.shields.io/github/issues/doanhien1205/chu-nhiem?style=for-the-badge&color=3363f5&labelColor=0f1626)](https://github.com/doanhien1205/chu-nhiem/issues)

![React](https://img.shields.io/badge/React_19-0f1626?style=flat-square&logo=react&logoColor=8fb0ff)
![Three.js](https://img.shields.io/badge/Three.js-0f1626?style=flat-square&logo=threedotjs&logoColor=8fb0ff)
![TypeScript](https://img.shields.io/badge/TypeScript-0f1626?style=flat-square&logo=typescript&logoColor=8fb0ff)
![Vite](https://img.shields.io/badge/Vite-0f1626?style=flat-square&logo=vite&logoColor=8fb0ff)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_4-0f1626?style=flat-square&logo=tailwindcss&logoColor=8fb0ff)
![Hono](https://img.shields.io/badge/Hono-0f1626?style=flat-square&logo=hono&logoColor=8fb0ff)
![SQLite](https://img.shields.io/badge/SQLite-0f1626?style=flat-square&logo=sqlite&logoColor=8fb0ff)
![Docker](https://img.shields.io/badge/Docker-0f1626?style=flat-square&logo=docker&logoColor=8fb0ff)
![Zalo](https://img.shields.io/badge/Zalo-0f1626?style=flat-square&logo=zalo&logoColor=8fb0ff)

[Demo](#-demo) · [Features](#-features) · [Quick start](#-quick-start) · [Deploy](#-deploy-for-a-school) · [How it works](#-how-it-works) · [Tiếng Việt](README.vi.md)

<br />

<img src="docs/media/demo.gif" width="760" alt="The 3D classroom: 35 students at their desks with name tags, warning rings under some chairs, the camera orbiting the room" />

<sub>The seating chart of class 7A in 3D. Rings under a chair flag absences and academic warnings; drag to orbit, scroll to zoom.</sub>

</div>

---

## ✨ What is this?

**Sổ chủ nhiệm** (*"the homeroom book"*) is a self-hosted web app for lower-secondary (THCS) homeroom teachers in Vietnam. It replaces the paper register, the grade spreadsheet, the class-fund notebook and the stream of individual Zalo messages with one place that **keeps a record of everything**.

The grading engine follows **Circular 22/2021/TT-BGDĐT** to the letter — including the rule that lifts a student's level when a single subject drags it down two levels — and discipline follows **Circular 19/2025/TT-BGDĐT**. Every rule is cross-checked against the full text of the circulars, cited in [`docs/TT22-RULES.md`](docs/TT22-RULES.md).

Parents get their own **portal**: sign in with the student code and their phone number, see where their child sits in the 3D classroom (classmates are shown only by initial), their grades, attendance and fund payments, and send a leave request from their phone.

## 🎬 Demo

<table>
  <tr>
    <td width="50%"><img src="docs/media/dashboard.jpg" alt="Dashboard with class size, warnings, recent violations and weekly ranking" /><p align="center"><b>Dashboard</b> · what needs attention today</p></td>
    <td width="50%"><img src="docs/media/scores.jpg" alt="Grade sheet with low scores in red" /><p align="center"><b>Grades</b> · type like Excel, averages update live</p></td>
  </tr>
  <tr>
    <td><img src="docs/media/summary.jpg" alt="Term summary with charts" /><p align="center"><b>Summary</b> · levels, rankings, printable report cards</p></td>
    <td><img src="docs/media/seating2d.jpg" alt="2D seating editor with drag-and-drop" /><p align="center"><b>Seating</b> · drag to swap, five auto-arrange rules</p></td>
  </tr>
  <tr>
    <td><img src="docs/media/fund.jpg" alt="Class fund overview with balance and charts" /><p align="center"><b>Class fund</b> · who paid, what was spent, the balance</p></td>
    <td><img src="docs/media/journal.jpg" alt="Homeroom journal with weekly summary" /><p align="center"><b>Homeroom journal</b> · weekly log written from the data</p></td>
  </tr>
</table>

<div align="center">
<img src="docs/media/phone.jpg" width="860" alt="Four phone screens of the parent portal: sign in, overview, the child's seat in 3D, grades" />
<br /><sub>The parent portal on a phone: sign in, overview, my child's seat, grades.</sub>
</div>

## 🧩 Features

- **Circular 22 grading engine** — term and year averages with exact half-up rounding, the four levels (Good / Fair / Pass / Fail) with the single-subject adjustment rule, conduct for the whole year from the official 16-case table, promotion, summer re-tests and honours. 227 unit tests on the rules alone.
- **3D classroom** — Three.js scene built from the room layout: desks, board, door, windows, cameras, and one figure per student at their seat. Overlays for today's absences, warnings, check-ins and birthdays; a 2D drag-and-drop editor with five auto-arrange rules and a printable chart.
- **Warnings that matter** — scores under 5 (configurable), averages under 3.5, approaching the 45-absence limit, repeated violations.
- **Discipline by Circular 19/2025** — violation levels 1–3 and the escalation reminder → criticism → self-review, with support activities and family confirmation.
- **Zalo for parents** — templates for low scores, violations, absences and report cards, sent through a Zalo Official Account, ZNS/ZBS templates, or by hand (copy + open chat) for teachers without an OA. Every message is logged.
- **Class fund & expenses** — collections per student, exemptions, an income/expense ledger with running balance, Excel export and a public statement to send to parents.
- **Digital paper trail** — every change is written to an activity log; each student has a timeline of messages, calls, violations, absences, payments and seat changes.
- **Homeroom journal** — weekly log, class meetings and parent-meeting minutes (printable), announcements, leave requests that become excused absences when approved, the lesson register, class officers and groups.
- **IoT ready** — register cameras (HLS / MJPEG), environment sensors and RFID readers; devices post readings and check-ins to `/api/iot/*` with their own token.
- **Excel in and out** — import students and grades from the school's spreadsheets, export everything back.
- **Self-hosted, private by default** — one Node process and one SQLite file; parent portal off until the teacher enables it.

## 🚀 Quick start

```bash
git clone https://github.com/doanhien1205/chu-nhiem.git
cd chu-nhiem
npm install
npm run db:seed      # sample class 7A: 36 students, a term of grades, fund, seating, devices
npm run dev          # app http://localhost:5173 · API http://localhost:3000
```

Requires Node.js 20.11+ (22 recommended). Copy `.env.example` to `.env` to set a password, the public URL and Zalo credentials.

## 🏫 Deploy for a school

```bash
cp .env.example .env                       # APP_PASSWORD, SESSION_SECRET, PUBLIC_BASE_URL
docker compose up -d --build               # app on 127.0.0.1:3000
echo "DOMAIN=sochunhiem.your-school.edu.vn" >> .env
docker compose --profile https up -d       # automatic HTTPS with Caddy
```

Or in one command on a fresh Ubuntu/Debian VPS (installs Docker, HTTPS, daily backups; re-run to update):

```bash
curl -fsSL https://raw.githubusercontent.com/doanhien1205/chu-nhiem/main/deploy/install.sh | sudo bash -s -- --domain sochunhiem.your-school.edu.vn
```

Backups, security checklist and the parent-portal setup are in [`docs/DEPLOY.md`](docs/DEPLOY.md).

## 🧠 How it works

```mermaid
flowchart LR
  ui([React SPA<br/>teacher]) --> api
  portal([Parent portal<br/>mobile]) --> api
  devices([Cameras · sensors · RFID]) --> iot{{"IoT API<br/>device token"}}
  iot --> api
  api[Hono API] --> engine[[Circular 22 engine<br/>pure functions]]
  api --> db[(SQLite<br/>Drizzle)]
  api --> zalo([Zalo OA · ZNS · manual])
  api --> log[(Activity log)]
  engine --> alerts[Warnings · summary · report cards]
```

- **The rules are pure functions.** [`src/domain`](src/domain) has no database or UI: every average, level, adjustment, promotion and warning is a tested function the server and the browser both use.
- **One contract.** Types and zod schemas in [`src/shared`](src/shared) are shared by API and client, so a field cannot drift between them.
- **Privacy by construction.** Parent sessions are separate signed cookies scoped to one student; the portal never returns another child's name.

| | |
| :-- | :-- |
| [`src/domain/`](src/domain) | Circular 22 engine: rounding, averages, levels, conduct, promotion, honours, alerts |
| [`src/server/`](src/server) | Hono API, Drizzle + SQLite, Zalo integration, Excel, seeding |
| [`src/client/`](src/client) | React app: grades, seating, fund, journal, settings |
| [`src/client/components/classroom3d/`](src/client/components/classroom3d) | The Three.js classroom and its 2D twin |
| [`src/client/portal/`](src/client/portal) | Parent portal |
| [`docs/`](docs) | Design, rules table, deployment guide, sourced research on the regulations |

## ✅ Quality

| Check | Result |
| :-- | :-- |
| `npm test` | 401 tests (rules engine + every API route) |
| `npm run typecheck` | strict TypeScript, server and client |
| `npm run e2e` | Playwright walks all 14 pages and the parent sign-in |
| CI | typecheck, tests and build on every pull request |

## 🗺 Roadmap

- [ ] Several teachers per school, each with their own classes
- [ ] Digital transcript (Học bạ số) export once the Ministry's format is published
- [ ] Push notifications for the parent portal
- [ ] Import timetables and grades directly from VnEdu / SMAS exports
- [ ] English interface

## 🙏 Credits

- Regulations: Circular 22/2021/TT-BGDĐT, Circular 19/2025/TT-BGDĐT and Circular 89/2026/TT-BGDĐT of the Ministry of Education and Training.
- Built with [React](https://react.dev), [Three.js](https://threejs.org), [Hono](https://hono.dev), [Drizzle](https://orm.drizzle.team), [Tailwind CSS](https://tailwindcss.com) and [Lucide](https://lucide.dev) icons.
- Messaging: [Zalo Official Account API](https://developers.zalo.me).

## 📄 License

[MIT](LICENSE). Changes are tracked in the [changelog](CHANGELOG.md).

Student data belongs to the school and the families. Host it in Vietnam, protect it with a password and HTTPS, and get parents' consent before connecting classroom cameras (Personal Data Protection Law 2025).
