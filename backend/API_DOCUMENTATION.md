# EventPass AI — Backend REST API Documentation

- **Base URL:** `/api/v1`
- **Format:** JSON (`Accept: application/json`, `Content-Type: application/json`)
- **Spécification OpenAPI:** [openapi.yaml](./openapi.yaml)

---

## Authentification & Contexte Multi-tenant

### Headers requis
| Header | Obligatoire | Description |
|---|---|---|
| `Accept` | Recommandé | `application/json` |
| `Authorization` | Routes privées | `Bearer <access_token>` (Laravel Sanctum) |
| `X-Organization-Id` | Routes tenant | ID entier de l'organisation active (l'utilisateur doit y avoir un `Membership` `active` et l'organisation doit être `active`) |

### Codes d'erreur standard
| Code HTTP | Signification | Exemple JSON |
|---|---|---|
| `400` | Header `X-Organization-Id` absent/invalide ou transition métier invalide (ex: double check-in, ticket révoqué) | `{"status":"error","message":"Missing X-Organization-Id header."}` |
| `401` | Token absent, invalide ou révoqué | `{"message":"Unauthenticated."}` |
| `403` | Rôle insuffisant, organisation étrangère ou événement public fermé | `{"status":"error","message":"Access to this organization is denied."}` |
| `404` | Ressource introuvable ou hors de l'organisation active | `{"status":"error","message":"Invalid ticket or ticket does not belong to this event."}` |
| `422` | Erreur de validation / capacité atteinte / doublon | `{"message":"...","errors":{"field":["..."]}}` |
| `429` | Rate limit dépassé | `{"message":"Too Many Attempts."}` |

### Pagination standard
Tous les endpoints de liste paginés acceptent `?page=1` et `?per_page=` (`1..100`, ou `1..50` sur `/public/events`) et retournent l'enveloppe Laravel Resource standard :
```json
{
  "data": [],
  "links": { "first": "...", "last": "...", "prev": null, "next": null },
  "meta": { "current_page": 1, "from": 1, "last_page": 1, "per_page": 15, "to": 1, "total": 1 }
}
```

### Matrice des rôles (`memberships.role`)
- `owner` : tous les droits, y compris suppression de l'organisation et gestion des propriétaires.
- `admin` : gestion des membres (hors `owner`), événements, formulaires, inscriptions, tickets, portes, scanners, check-ins, statistiques et audit logs.
- `event_manager` : gestion des événements, formulaires, annulation d'inscriptions, révocation de tickets, portes, scanners, check-ins, lecture des membres/participants et statistiques.
- `checkin_staff` : consultation événements/inscriptions/participants/portes/scanners, exécution des check-ins et historique des check-ins.
- `participant` : consultation des événements et de l'organisation.

---

## 1. Authentification & Profil

### `POST /api/v1/auth/register` *(Public — Rate limit: 5/min par IP)*
Cree un compte participant ou organisateur. Pour un compte organisateur, `organization_name` est requis et `organization_slug` est facultatif : s’il est absent, l’API le génère automatiquement. Un compte participant peut être créé sans organisation.
- **Validations :** `name` (required, string, max:255), `email` (required, email, unique:users), `password` (required, min:8), `account_purpose` (`participant` ou `organizer`), `organization_name` (requis pour `organizer`), `organization_slug` (facultatif, alpha_dash, unique:organizations).
- **Requête :**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "SecurePassword123!",
  "organization_name": "Tech Corp",
  "organization_slug": "tech-corp"
}
```
- **Réponse `201 Created` :**
```json
{
  "status": "success",
  "message": "Registration successful",
  "access_token": "1|...",
  "token_type": "Bearer",
  "user": { "id": 1, "name": "John Doe", "email": "john@example.com", "created_at": "2026-12-05T10:00:00+00:00" },
  "organization": { "id": 1, "name": "Tech Corp", "slug": "tech-corp", "status": "active", "branding_settings": null, "created_at": "2026-12-05T10:00:00+00:00" }
}
```

### `POST /api/v1/auth/login` *(Public — Rate limit: 10/min par IP+email)*
- **Validations :** `email` (required, email), `password` (required, string).
- **Réponse `200 OK` :** retourne `access_token`, `token_type`, `user`, `organizations` (adhésions actives uniquement).

### `POST /api/v1/auth/logout` *(Privé — `auth:sanctum`)*
Révoque le token Bearer courant. Retourne `200 OK`.

### `GET /api/v1/user` *(Privé — `auth:sanctum`)*
Retourne `user` et la liste de ses `organizations` avec `role` et `membership_status`.

---

## 2. Organisations (`/api/v1/organizations`) *(Privé — `auth:sanctum`, sans `X-Organization-Id`)*

| Méthode | URL | Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/organizations` | Authentifié | Liste des organisations actives de l'utilisateur |
| `POST` | `/api/v1/organizations` | Authentifié | Crée une organisation (`name`, `slug`, `branding_settings`) et assigne `owner` |
| `GET` | `/api/v1/organizations/{organization}` | Membre actif | Détails de l'organisation |
| `PUT`/`PATCH` | `/api/v1/organizations/{organization}` | `owner`, `admin` | Met à jour `name`, `slug`, `branding_settings` |
| `DELETE` | `/api/v1/organizations/{organization}` | `owner` | Supprime l'organisation |

---

## 3. Adhésions & Rôles (`/api/v1/memberships`) *(Privé — `auth:sanctum` + `X-Organization-Id`)*

| Méthode | URL | Permission | Paramètres / Body |
|---|---|---|---|
| `GET` | `/api/v1/memberships` | `owner`, `admin`, `event_manager` | Query: `role`, `status`, `search`, `per_page` (1..100) |
| `POST` | `/api/v1/memberships` | `owner`, `admin` | Body: `email` (user existant), `role` (`admin\|event_manager\|checkin_staff\|participant`), `status` (`active\|invited`) |
| `PATCH`/`PUT` | `/api/v1/memberships/{membership}` | `owner` (tout), `admin` (sauf `owner`) | Body: `role`, `status` (bloque la rétrogradation/suspension du dernier `owner` actif) |
| `DELETE` | `/api/v1/memberships/{membership}` | `owner` (tout), `admin` (sauf `owner`) | Supprime l'adhésion (bloque la suppression du dernier `owner` actif) |

---

## 4. Événements (Privés & Publics)

### Endpoints organisateur *(Privé — `auth:sanctum` + `X-Organization-Id`)*
| Méthode | URL | Permission | Paramètres / Body |
|---|---|---|---|
| `GET` | `/api/v1/events` | Tout membre actif | Query: `status`, `visibility`, `search`, `per_page` (1..100). Inclut `registrations_count`, `check_ins_count`. |
| `POST` | `/api/v1/events` | `owner`, `admin`, `event_manager` | Body: `title`, `description`, `start_at`, `end_at`, `capacity`, `status` (`draft\|published\|archived`), `visibility` (bool) |
| `GET` | `/api/v1/events/{event}` | Tout membre actif | Détails de l'événement avec compteurs |
| `PUT`/`PATCH` | `/api/v1/events/{event}` | `owner`, `admin`, `event_manager` | Mises à jour complètes ou partielles (`PATCH`) |
| `DELETE` | `/api/v1/events/{event}` | `owner`, `admin`, `event_manager` | Supprime l'événement |

### Endpoints publics *(Public — Rate limit: 60/min par IP)*
Uniquement accessibles si `status === 'published'`, `visibility === true`, et `end_at` futur :
- `GET /api/v1/public/events` : liste paginée (`?search=`, `?per_page=1..50`) avec `remaining_capacity`.
- `GET /api/v1/public/events/{event}` : fiche publique de l'événement (`403` si brouillon/archivé/masqué/terminé).

---

## 5. Formulaires dynamiques (`/api/v1/events/{event}/form`)

- `GET /api/v1/events/{event}/form` *(Public — Rate limit: 60/min)* : retourne le schéma du formulaire si l'événement est ouvert publiquement (`403` sinon).
- `GET /api/v1/events/{event}/form/manage` *(Privé — `auth:sanctum` + `X-Organization-Id`)* : consultation pour l'organisateur même si l'événement est `draft` ou masqué.
- `POST /api/v1/events/{event}/form` *(Privé — `owner`, `admin`, `event_manager`)* : crée ou met à jour `schema_json`.
```json
{
  "schema_json": {
    "fields": [
      { "name": "company", "type": "text", "label": "Entreprise", "required": true, "min": 2, "max": 100 },
      { "name": "t_shirt_size", "type": "select", "required": true, "options": ["S", "M", "L", "XL"] }
    ]
  }
}
```
Types supportés : `text`, `textarea`, `string`, `email`, `integer`, `number`, `boolean`, `checkbox`, `select`, `radio`, `multiselect`.

---

## 6. Inscriptions, Participants & Tickets

### Inscription publique
- `POST /api/v1/events/{event}/register` *(Public — Rate limit: 15/min par IP+événement)*
  - Uniquement pour événements publiés, visibles et non terminés (`403` sinon).
  - Vérifie capacité sous transaction (`lockForUpdate()`) et unicité email par événement (`422`).
  - Valide dynamiquement `answers` contre `schema_json` (requis, types, min/max, email, options, rejet des champs inconnus).
  - Génère un token aléatoire 256 bits (`ticket_token`, retourné **une seule fois**) et stocke uniquement son hash SHA-256 en base.
  - Envoie `RegistrationConfirmedNotification` après commit.

### Consultation & Révocation des tickets
- `GET /api/v1/tickets/{token}` *(Public — Rate limit: 60/min)*
  - Calcule le SHA-256 du token reçu et retourne `PublicTicketResource` (`ticket_id`, `status`, `issued_at`, `revoked_at`, champs publics de `event`, et `participant.name` uniquement — jamais `email`, `phone`, `organization_id`, ni `token_hash`).
- `GET /api/v1/events/{event}/tickets` *(Privé — `owner`, `admin`, `event_manager`)* : liste paginée (`?status=valid|used|revoked`, `?per_page=`) sans `token_hash`.
- `POST /api/v1/tickets/{ticket}/revoke` *(Privé — `owner`, `admin`, `event_manager`)* : révoque un ticket `valid` (`422` si `used`, `400` si déjà `revoked`).

### Gestion organisateur des inscriptions & participants *(Privé — `auth:sanctum` + `X-Organization-Id`)*
- `GET /api/v1/events/{event}/registrations` (`owner`, `admin`, `event_manager`, `checkin_staff`) — Query: `status`, `search`, `per_page`.
- `POST /api/v1/registrations/{registration}/cancel` (`owner`, `admin`, `event_manager`) — Annule l'inscription et révoque son ticket valide.
- `GET /api/v1/participants` & `GET /api/v1/participants/{participant}` (`owner`, `admin`, `event_manager`, `checkin_staff`) — Query: `search`, `per_page`.

---

## 7. Portes, Scanners & Check-in *(Privé — `auth:sanctum` + `X-Organization-Id`)*

### Portes (`/api/v1/gates`)
- `GET` / `GET /{gate}` (`owner`, `admin`, `event_manager`, `checkin_staff`) — Query `index`: `event_id`, `per_page`.
- `POST` / `PUT`/`PATCH /{gate}` / `DELETE /{gate}` (`owner`, `admin`, `event_manager`).

### Appareils de scan (`/api/v1/devices`)
- `GET` / `GET /{device}` (`owner`, `admin`, `event_manager`, `checkin_staff`) — Query `index`: `gate_id`, `status` (`active|disabled`), `per_page`.
- `POST` / `PUT`/`PATCH /{device}` / `DELETE /{device}` (`owner`, `admin`, `event_manager`).

### Check-in & Historique
- `POST /api/v1/events/{event}/check-in` *(Rate limit: 120/min — `owner`, `admin`, `event_manager`, `checkin_staff`)*
  - Body : `{"token": "<raw_qr_token>", "gate_id": 1, "device_id": 1}` (`token_hash` en entrée reste accepté par rétrocompatibilité et est haché côté serveur).
  - Rejette les scanners `disabled` (`422`), les `gate_id`/`device_id` étrangers (`422`), les billets d'un autre événement/organisation (`404`), les billets `revoked` (`400`) et les doubles check-in (`400` + trace `result=false`).
- `GET /api/v1/events/{event}/check-ins` (`owner`, `admin`, `event_manager`, `checkin_staff`) — Historique paginé (`?result=true|false`, `?gate_id=`, `?per_page=`).

---

## 8. Statistiques & Audit Logs *(Privé — `auth:sanctum` + `X-Organization-Id`)*

- `GET /api/v1/events/{event}/stats` (`owner`, `admin`, `event_manager`) : retourne `event_title`, `total_registrations`, `confirmed_registrations`, `cancelled_registrations`, `total_check_ins`, `failed_check_ins`, `attendance_rate`, `capacity`, `remaining_capacity`.
- `GET /api/v1/audit-logs` (`owner`, `admin` uniquement) — Query: `action`, `target_type`, `per_page`.
