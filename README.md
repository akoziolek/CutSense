# CutSense

CutSense is a web-based tool for sewing hobbyists, independent tailors, and small studios that automates the layout of sewing patterns on fabric. Preparing a layout manually, especially when working with irregular fabric remnants or tight material budgets, is slow and error-prone, while traditional CAD/nesting software is costly and built for industrial factories. CutSense brings boundary detection and 2D nesting optimization directly to the browser.

## Features

- **Photo-based boundary detection:** Upload photos of fabrics or paper patterns to automatically extract piece contours and usable fabric shapes.
- **Automated 2D nesting:** Generate optimized piece layouts in under a minute to minimize material waste.
- **Algorithm comparison & metrics:** Compare different nesting algorithms using detailed statistics, including remaining fabric area, usable scraps, waste percentage, and execution time.
- **Pattern & fabric library:** Store, organize, search, and filter custom patterns and fabrics in one place.
- **Print-ready PDF export:** Export layouts as a full-layout overview or tiled across multiple A4 pages at a true 1:1 scale for home printing.

## Architecture & Tech Stack

| Component      | Stack                                       | Responsibility                                                                    |
| -------------- | ------------------------------------------- | --------------------------------------------------------------------------------- |
| Frontend       | Vue 3, TypeScript, Pinia, Tailwind CSS      | Interactive workspace, library management, layout preview and manual adjustments  |
| Backend        | NestJS, TypeScript, Drizzle ORM             | REST API, authentication, storage handling, PDF generation, nesting orchestration |
| Shapes engine  | Python 3.12, FastAPI, Ultralytics           | Image processing and contour extraction for uploaded fabrics and patterns         |
| Data & storage | PostgreSQL (PostGIS), S3-compatible storage | Spatial geometry storage, application data, and uploaded/generated files          |

## Prerequisites & Quick Start (Docker)

Prerequisites:

- Docker and Docker Compose
- Node.js 22+ and Python 3.12 (only required for running services outside Docker)

1. Clone the repository:

```powershell
git clone [https://github.com/akoziolek/ZPI.git](https://github.com/akoziolek/ZPI.git)
cd ZPI
```

2. Configure environment variables using the provided templates:

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
```

Fill in the required credentials (database, S3 storage, and OAuth/JWT settings) in both `.env` files before starting the application.

3. Build and start all services:

```powershell
docker compose up --build
```

Once running, the services are available at:

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:3000/v1`
- **API Documentation (Swagger):** `http://localhost:3000/api`

## Local Development

To run individual services directly on your machine (with PostgreSQL and S3 storage running):

**Frontend**

```powershell
cd frontend
npm install
npm run dev
```

**Backend**

```powershell
cd backend
npm install
npm run db:migrate
npm run start:dev
```

**Shapes engine**

```powershell
cd shapes-engine
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn main:app --app-dir src --host 127.0.0.1 --port 8000 --reload
```

## Testing

**Backend (unit & integration)**

```powershell
cd backend
npm run test
npm run test:e2e
```

**Frontend (unit & E2E)**

```powershell
cd frontend
npm run test:unit
npm run test:e2e
```

## Project Structure

```text
ZPI/
├── backend/          # NestJS API, database schema, and migrations
├── frontend/         # Vue 3 application and Cypress E2E tests
├── shapes-engine/    # FastAPI image segmentation and contour service
├── scripts/          # Initialization scripts for local database and storage
└── docker-compose.yaml
```
