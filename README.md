<div align="center">

# EventPass AI

**Discover events, manage registrations, and make event check-in simple.**

An event platform for participants, organizers, and check-in staff, with AI assistance for event discovery and organizer insights.

![Laravel](https://img.shields.io/badge/Laravel-13-FF2D20?logo=laravel&logoColor=white)
![React](https://img.shields.io/badge/React-18-149ECA?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)

</div>

> The application interface is currently in French. This README is in English to make the project easier to discover and understand on GitHub.

## What you can do

| Workspace | Features |
| --- | --- |
| **Participants** | Browse public events, register with event forms, view registrations, and access QR tickets. |
| **Organizers** | Create an organization, publish and manage events, review participants and tickets, manage team access, and see attendance analytics and audit history. |
| **Check-in staff** | Use organizer-issued scanner activation codes to validate QR tickets for authorized events. |

### AI features

- **Event discovery assistant:** ask for events in natural language; it searches the public event catalog and answers using matching event details.
- **Event assistant:** ask questions about a specific public event.
- **Organizer insights:** get a summary of event performance and practical suggestions based on aggregate registration and attendance metrics. These insights do not use participant names or contact details.

AI features require a server-side provider key. The app supports OpenRouter and the OpenAI API.

## Project layout

```text
backend/   Laravel API, authorization, database, ticketing, check-in, and AI services
frontend/  React web application built with Vite
```

The backend API is the source of truth for application data and permissions. See the [API documentation](backend/API_DOCUMENTATION.md) and [OpenAPI specification](backend/openapi.yaml).

## Run locally

### Requirements

- PHP 8.3 or later, Composer, and the PHP SQLite PDO extension
- Node.js and npm
- SQLite

### 1. Start the API

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
touch database/database.sqlite
php artisan migrate
php artisan serve
```

Laravel serves the API at `http://localhost:8000` by default.

### 2. Start the web app

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Vite serves the app at `http://localhost:5173`. The default frontend API path is `/api/v1`; see `frontend/.env.example` to configure a different API URL.

## Configure AI

Add your provider key to `backend/.env`. For OpenRouter, configure `OPENROUTER_API_KEY` and, if needed, `OPENROUTER_BASE_URL` or `OPENROUTER_MODEL`. Direct OpenAI configuration is also available through the `OPENAI_*` settings.

Keep API keys in the backend environment. Never put provider secrets in frontend variables or commit them to Git.

## Run checks

Frontend tests and production build:

```bash
cd frontend
npm test -- --run
npm run build
```

Backend tests:

```bash
cd backend
php artisan test
```

Make sure the PHP SQLite PDO extension is enabled before running the backend test suite.

## Deploy

The frontend and Laravel API deploy as separate services from this repository:

1. **Frontend on Vercel:** import the GitHub repository and set the project root directory to `frontend`. Add `VITE_API_BASE_URL` with the public Laravel API URL ending in `/api/v1`.
2. **Backend on Laravel Cloud:** connect the same GitHub repository and select the `backend` application when prompted. Attach a managed PostgreSQL or MySQL database and object storage for event cover images. Use `php artisan migrate --force` as the deploy command.
3. **Connect the domains:** set `APP_URL` on the backend, and set `CORS_ALLOWED_ORIGINS` to the exact Vercel site origin, such as `https://your-app.vercel.app`. Separate multiple allowed origins with commas.
4. **Configure secrets:** add `OPENROUTER_API_KEY` to the backend's encrypted environment secrets if you want the AI features enabled. Keep it off Vercel's frontend environment.

The production database and uploaded images must use persistent managed services. The local SQLite database and local filesystem disk are intended for development.
