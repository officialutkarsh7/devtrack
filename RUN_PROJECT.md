# Run DevTrack (Windows PowerShell)

## If you've already set it up

Open PowerShell in VS Code. Check the PostgreSQL service is running:

```powershell
Get-Service -Name "postgresql*"
cd $HOME\devtrack
git status
git pull --ff-only origin main
```

Backend terminal:

```powershell
cd $HOME\devtrack\backend
npm.cmd ci
npx.cmd prisma migrate deploy
npm.cmd run dev
```

Frontend terminal:

```powershell
cd $HOME\devtrack\frontend
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:3000. Keep both terminals running. Stop a server with Ctrl+C. Do not reset the database or overwrite the existing .env. If npm.ps1 is blocked, use npm.cmd and npx.cmd. Nothing needs Python or a virtual environment.

## First-time setup

1. Install Node.js 22.12+ (or compatible newer LTS), Git, PostgreSQL 17. Start PostgreSQL. Create the database:

```powershell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -h localhost -p 5432
```

In psql, execute `CREATE DATABASE devtrack;` then `\q`. Adjust the installation path if necessary.

2. From the repository root:

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env.local
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
code backend\.env
```

Configure DATABASE_URL with your local PostgreSQL password encoded as a URL component (e.g. @ becomes %40). Generate and paste a unique JWT_SECRET using the node command above. Never commit your real .env files. Set frontend origin and API URL to matching localhost ports; don't mix localhost and 127.0.0.1. Then run the two terminals as above and register an account. Optional demo data: `npm.cmd run seed` in backend (use only a disposable demo database).

## Testing

In frontend, run:

```powershell
npm.cmd run lint
npm.cmd run test:filters
npm.cmd run build
npm.cmd audit
```

Backend integration suites use a separate database. Create it via psql with `CREATE DATABASE devtrack_test;`. Run from backend:

```powershell
$env:DEVTRACK_TEST_DATABASE_URL = Read-Host "Enter test database URL (devtrack_test)"
$previous = $env:DATABASE_URL
try {
    $env:DATABASE_URL = $env:DEVTRACK_TEST_DATABASE_URL
    npx.cmd prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw "Test migration failed" }
} finally {
    if ($null -eq $previous) { Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue }
    else { $env:DATABASE_URL = $previous }
}
npm.cmd run build
npm.cmd run test:projects
npm.cmd run test:issues
npm.cmd audit
Remove-Item Env:DEVTRACK_TEST_DATABASE_URL
```

These tests create temporary accounts/records and clean up their fixtures. Never point tests at your main database.

Manual smoke test: register/login; create projects and issues; invite a second account and accept; confirm viewer restrictions; assign to a contributor; test My Issues, combined search, due dates and sorting; move a card, add a comment, inspect activity; refresh to confirm persistence, and test mobile width.
