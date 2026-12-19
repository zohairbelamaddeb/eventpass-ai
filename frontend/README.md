# EventPass AI : Frontend

React (JavaScript/JSX) + Vite + Tailwind CSS. Aucun TypeScript.

## Démarrage
    npm install
    cp .env.example .env     # optionnel
    npm run dev              # http://localhost:5173

En développement, `/api` est relayé vers `http://localhost:8000` (proxy Vite) : pas de CORS à configurer.
Pour viser l'API directement : `VITE_API_BASE_URL=http://localhost:8000/api/v1` (autoriser l'origine côté Laravel).

## Structure
src/{components,layouts,pages,routes,services,hooks,context,utils,styles,assets}

Références backend : API_DOCUMENTATION.md et openapi.yaml (le backend est la seule autorité métier).
