# FlexSpace

FlexSpace is a full-stack flexible workspace and coworking reservation platform. It enables guests and members to discover and book **Hot Desks**, **Dedicated Desks**, **Meeting Rooms**, and **Private Offices** on an hourly basis without long-term contracts, while allowing hosts to list and manage their workspaces.

---

## Key Features & Goals

- **Guest-First Discovery:** Public pages (`/`, `/spaces`, `/spaces/[id]`) are server-rendered and accessible without authentication, supporting filtering by city, workspace type, and minimum capacity.
- **Hourly Booking & Availability:** Authenticated users can reserve spaces with real-time conflict checking, transparent hourly pricing, and cancellation support (up to 24 hours before start time) from their personal dashboard (`/dashboard`).
- **Host Workspace Listing:** Authenticated users can publish new workspaces (`/spaces/new`) with capacity, location, pricing, and amenities.
- **JWT Authentication & Refresh Token Rotation:** Secure authentication using short-lived JWT access tokens, refresh token rotation (`/api/auth/refresh-token`), and automatic client-side session synchronization.
- **Standardized Error Handling:** Backend exceptions and validation errors are returned as RFC 7807 `ProblemDetails` and `ValidationProblemDetails`.

---

## Tech Stack

### Backend
- **.NET 9** (`net9.0`) & **ASP.NET Core Web API**
- **MediatR** (`14.2.0`) — CQRS & in-process messaging
- **FluentValidation** (`12.1.1`) — Pipeline request validation
- **Entity Framework Core** (`9.0.0`) & **Npgsql** (`9.0.0`) — ORM & PostgreSQL provider
- **PostgreSQL 17** — Relational database
- **JWT Bearer Authentication** & **BCrypt.Net-Next** (`4.2.0`) — Token auth & password hashing
- **Swashbuckle (Swagger / OpenAPI)** — Interactive API documentation

### Frontend
- **Next.js 16** (`16.3.5`, App Router, Turbopack, `standalone` output)
- **React 19** & **TypeScript 5**
- **Tailwind CSS v4**
- **Lucide React** — Icons
- **React Hot Toast** — Toast notifications

### DevOps & Containerization
- **Docker** (multi-stage builds for .NET SDK/ASP.NET, EF Core Migrator, and Next.js standalone runner)
- **Docker Compose** — Orchestrates `db`, `migrator`, `backend`, and `frontend` services

---

## Architecture

### Backend — Clean Architecture, DDD & Vertical Slices

The backend (`backend/src`) enforces strict layer boundaries:

```text
FlexSpace.WebApi          (Thin Controllers, ExceptionHandlingMiddleware, Auth/CORS)
       │
       ▼
FlexSpace.Application     (Vertical Slices: Commands, Queries, Validators, DTOs, Interfaces)
       ▲
       │
FlexSpace.Infrastructure  (EF Core DbContext, Entity Configurations, Repositories, Query Services, JWT, BCrypt)
       │
       ▼
FlexSpace.Domain          (Pure C# Entities, Value Objects, Enums, Domain Events)
```

- **`FlexSpace.Domain`**: Pure C# domain model with zero external dependencies beyond `MediatR.Contracts` for domain events. Encapsulates business invariants and state transitions via private setters and explicit domain methods.
- **`FlexSpace.Application`**: Organized by feature slices (`Features/Auth`, `Features/Spaces`, `Features/Bookings`). Contains MediatR handlers, CQRS models, FluentValidation validators, `ValidationBehavior`, and abstract repository/query interfaces. Has **no dependency on EF Core**.
- **`FlexSpace.Infrastructure`**: Implements Application contracts with EF Core (`ApplicationDbContext`), separate `IEntityTypeConfiguration<T>` classes, write repositories for aggregates, `AsNoTracking()` read query services projecting directly to DTOs, BCrypt password hashing, and JWT generation.
- **`FlexSpace.WebApi`**: Thin controllers delegating directly to `IMediator`, with global `ExceptionHandlingMiddleware` translating domain/validation exceptions into RFC 7807 `ProblemDetails`.

### Frontend — Next.js App Router & Feature Modules

- **Server & Client Component Split:** Public pages default to Server Components for SSR/ISR data fetching, while interactive forms, filters, and booking widgets use Client Components (`"use client"`).
- **Centralized API Client (`src/lib/api-client.ts`):** Handles base URL resolution (supporting both browser requests and container-internal SSR requests via `INTERNAL_API_BASE_URL`), attaches `Authorization: Bearer <token>` headers, performs automatic refresh token rotation on `401`, and normalizes backend `ProblemDetails` into typed `ApiError` instances.
- **Route Protection (`src/middleware.ts` & `AuthContext`):** Protects private routes (`/dashboard`, `/spaces/new`) and validates JWT/refresh token expiration client-side so navigation state stays accurate.

---

## Project Structure

```text
FlexSpace/
├── backend/
│   ├── Dockerfile
│   ├── FlexSpace.sln
│   └── src/
│       ├── FlexSpace.Domain/
│       ├── FlexSpace.Application/
│       ├── FlexSpace.Infrastructure/
│       └── FlexSpace.WebApi/
├── frontend/
│   ├── Dockerfile
│   └── src/
│       ├── app/                  # App Router pages (/, /spaces, /spaces/[id], /spaces/new, /dashboard, /login, /register)
│       ├── components/           # Shared layout components (Navbar, Footer)
│       ├── features/             # Feature modules (auth, spaces, bookings)
│       ├── lib/                  # api-client.ts
│       └── middleware.ts         # Route guard for protected pages
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Getting Started

### Option 1: Run with Docker Compose (Recommended)

1. **Create your environment file** from the template:
   ```bash
   cp .env.example .env
   ```
   Update values in `.env` if needed (PostgreSQL credentials, ports, JWT secret).

2. **Build and start all services:**
   ```bash
   docker compose up -d --build
   ```
   This starts:
   - `db` (`postgres:17-alpine`) with healthchecks and persistent `postgres_data` volume
   - `migrator` (runs `dotnet ef database update` once `db` is healthy)
   - `backend` (.NET 9 Web API, exposed on `http://localhost:5292`)
   - `frontend` (Next.js 16 standalone server, exposed on `http://localhost:3000`)

3. **Access the application:**
   - **Frontend:** http://localhost:3000
   - **Backend API:** http://localhost:5292/api
   - **Swagger UI:** http://localhost:5292/swagger (when `ASPNETCORE_ENVIRONMENT=Development`)

4. **Useful Docker commands:**
   ```bash
   docker compose ps
   docker compose logs -f backend frontend
   docker compose down
   ```

---

### Option 2: Run Locally (Without Docker)

#### Prerequisites
- [.NET 9 SDK](https://dotnet.microsoft.com/download)
- [Node.js 22+](https://nodejs.org/)
- [PostgreSQL 17](https://www.postgresql.org/)

#### 1. Backend
Configure your PostgreSQL connection string and JWT secret via .NET User Secrets (from `backend/src/FlexSpace.WebApi`):
```bash
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Port=5432;Database=flexspace_db;Username=postgres;Password=your_password"
dotnet user-secrets set "Jwt:SecretKey" "YourSuperSecretDevelopmentKeyAtLeast32Chars!"
```

Apply EF Core migrations and run the API:
```bash
cd backend
dotnet ef database update --project src/FlexSpace.Infrastructure --startup-project src/FlexSpace.WebApi
dotnet run --project src/FlexSpace.WebApi
```

#### 2. Frontend
Create `frontend/.env.local`:
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5292/api
```

Install dependencies and start the development server:
```bash
cd frontend
npm install
npm run dev
```

---

## API Endpoints Overview

| Area | Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :---: | :--- |
| **Auth** | `POST` | `/api/auth/register` | Public | Register a new user account |
| **Auth** | `POST` | `/api/auth/login` | Public | Authenticate and receive access + refresh tokens |
| **Auth** | `POST` | `/api/auth/refresh-token` | Public | Rotate refresh token and issue a new access token |
| **Spaces** | `GET` | `/api/spaces` | Public | List active spaces (supports `city`, `type`, `minCapacity`) |
| **Spaces** | `GET` | `/api/spaces/{id}` | Public | Get details for a specific space |
| **Spaces** | `POST` | `/api/spaces` | Bearer | Create a new workspace listing |
| **Bookings** | `GET` | `/api/bookings/my-bookings` | Bearer | Get bookings for the authenticated user |
| **Bookings** | `POST` | `/api/bookings` | Bearer | Create a new hourly booking |
| **Bookings** | `DELETE` | `/api/bookings/{id}/cancel` | Bearer | Cancel an existing booking |
