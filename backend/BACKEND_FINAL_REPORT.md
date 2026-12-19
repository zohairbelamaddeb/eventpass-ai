# EventPass AI — Backend Final Report

**Date :** 2026-12-05  
**Environnement validé :** Laravel `13.45.0` · PHP `8.5.13` · MariaDB `13.1.2-MariaDB` (`eventpass_test`)  
**Périmètre :** Backend API REST (`/api/v1`) uniquement (aucun code Frontend React, aucune intégration IA, aucun déploiement).

---

## 1. Modules entièrement terminés

| Module | Contrôleurs / Services / Policies | Fonctionnalités couvertes |
|---|---|---|
| **Authentification & Profil** | `AuthController`, `RegisterRequest`, `LoginRequest`, `UserResource` | Inscription (utilisateur + organisation + rôle `owner`), login Sanctum, logout (révocation token), profil utilisateur, rate limiting, audit logs |
| **Organisations & Adhésions** | `OrganizationController`, `MembershipController`, `OrganizationPolicy`, `MembershipPolicy`, `Store/Update*Request`, `OrganizationResource`, `MembershipResource` | CRUD organisation, gestion des membres (ajout, filtres/recherche paginés, changement de rôle/statut, suppression), protection du dernier `owner` actif, blocage escalade `admin` -> `owner` |
| **Multi-tenancy stateless** | `OrganizationContext`, `EnsureOrganizationContext`, `BelongsToOrganization` | Contexte tenant par requête (`$request->attributes`, zéro dépendance `session()`), vérification stricte de `X-Organization-Id` + `Membership` active en base, global scope qualifié |
| **Événements (Organisateur & Public)** | `EventController`, `PublicEventController`, `EventPolicy`, `StoreEventRequest`, `UpdateEventRequest`, `EventResource`, `PublicEventResource` | CRUD complet + `PATCH` partiel, pagination, filtres (`status`, `visibility`), recherche (`search`), compteurs `registrations_count` / `check_ins_count`, endpoints publics filtrés (`published` + `visibility` + non terminés) |
| **Formulaires dynamiques** | `RegistrationFormController`, `StoreRegistrationFormRequest`, `DynamicFormValidator` | Création/mise à jour du schéma (`schema_json`), prévisualisation organisateur (`draft` inclus), lecture publique protégée, validation dynamique (requis, types, `min`/`max`, email, `options`, rejet des champs inconnus) |
| **Participants & Inscriptions** | `RegistrationController`, `ParticipantController`, `StoreRegistrationRequest`, `RegistrationResource`, `OrganizerRegistrationResource`, `ParticipantResource` | Inscription publique atomique (`lockForUpdate()` capacité + anti-doublon insensible à la casse), liste organisateur paginée/filtrée, annulation d'inscription (+ révocation ticket), liste/détail participants |
| **Tickets & QR Codes** | `TicketController`, `Ticket`, `TicketPolicy`, `PublicTicketResource`, `OrganizerTicketResource` | Token aléatoire 256 bits retourné une seule fois, stockage exclusif du SHA-256 en base (`token_hash` masqué), consultation publique filtrée sans PII sensible, liste organisateur, révocation autorisée + audit |
| **Portes & Appareils de scan** | `GateController`, `ScannerDeviceController`, `GatePolicy`, `ScannerDevicePolicy`, `GateResource`, `ScannerDeviceResource` | CRUD complet portes et scanners, filtres/pagination, vérification d'appartenance à l'organisation, désactivation de scanner bloquant les scans, suivi `last_seen_at` |
| **Check-in & Historique** | `CheckInController`, `ScanCheckInRequest`, `CheckInResource` | Scan transactionnel avec `lockForUpdate()`, hachage serveur du token QR, prévention des doubles check-in, rejet des tickets révoqués/étrangers/hors événement et des scanners `disabled`, historique paginé/filtré |
| **Notifications** | `RegistrationConfirmedNotification`, `NotificationLog` | Dispatch asynchrone après commit (`DB::afterCommit`) via `Participant` (`Notifiable`) + trace dans `notifications` |
| **Statistiques & Audit Logs** | `AnalyticsController`, `AuditLogController`, `AuditLogger`, `AuditLogResource` | Agrégats d'événement (`total_registrations`, `confirmed_registrations`, `cancelled_registrations`, `total_check_ins`, `failed_check_ins`, `attendance_rate`, `remaining_capacity`), journal d'audit consultable (`owner`/`admin`) sans secrets |

---

## 2. Modules partiellement terminés / non implémentés (migrations existantes uniquement)

Ces tables disposent de leur migration SQL validée sur MariaDB mais n'ont pas encore de modèles/contrôleurs/routes (volontairement non créés à cette étape) :

1. **`event_categories`** (`2026_12_05_123509_create_event_categories_table.php`) — catégories/quotas de billets par événement (et `registrations.category_id`).
2. **`event_sessions`** (`2026_12_05_123518_create_sessions_table_custom.php`) — sous-sessions / ateliers d'un événement.
3. **`session_registrations`** (`2026_12_05_123519_create_session_registrations_table.php`) — inscriptions des participants aux sessions.
4. **`certificates`** (`2026_12_05_123521_create_certificates_table.php`) — génération et vérification de certificats de présence.
5. **`ai_usage`** (`2026_12_05_123523_create_ai_usage_table.php`) — suivi des quotas/coûts IA (réservé à la future phase IA).
6. **`roles`** (`2026_12_05_123507_create_roles_table.php`) — table squelette inutilisée (les rôles sont portés par `memberships.role`).

---

## 3. Corrections effectuées lors de cette mission

- **Form Requests dédiés (14 classes)** : extraction de toutes les validations inline hors des contrôleurs (`RegisterRequest`, `LoginRequest`, `StoreOrganizationRequest`, `UpdateOrganizationRequest`, `StoreMembershipRequest`, `UpdateMembershipRequest`, `UpdateEventRequest`, `StoreRegistrationFormRequest`, `StoreRegistrationRequest`, `ScanCheckInRequest`, `StoreGateRequest`, `UpdateGateRequest`, `StoreScannerDeviceRequest`, `UpdateScannerDeviceRequest`).
- **Autorisation avant validation dans les Form Requests** : vérification des policies dans `authorize()` pour retourner `403` avant l'évaluation des règles de champs (a corrigé un retour `422` au lieu de `403` lorsqu'un rôle non autorisé soumettait un payload incomplet).
- **Correction `PATCH` partiel sur les événements** : `UpdateEventRequest` compare `end_at` avec `start_at` existant si `start_at` n'est pas fourni dans le `PATCH`.
- **Complétion CRUD et pagination/filtres** : ajout de `MembershipController`, `ParticipantController`, `PublicEventController`, `AuditLogController`, `RegistrationController@index` & `cancel`, `TicketController@index`, `CheckInController@index`, `RegistrationFormController@manage`, et CRUD complet sur `ScannerDeviceController`.
- **Suppression du N+1 sur `CheckInController@scan`** : eager loading de `registration.participant` et agrégations SQL groupées dans `AnalyticsController`.
- **Documentation REST & OpenAPI** : mise à jour complète de [API_DOCUMENTATION.md](file:///home/zohair/Documents/appEventPass/backend/API_DOCUMENTATION.md) et création de [openapi.yaml](file:///home/zohair/Documents/appEventPass/backend/openapi.yaml).

---

## 4. Problèmes de sécurité corrigés

- **Scanners désactivés bloqués** : `ScanCheckInRequest` vérifie `status = 'active'` sur `scanner_devices` en plus de `organization_id` (empêche l'utilisation d'un appareil désactivé) et `CheckInController` met à jour `last_seen_at`.
- **Autorisation préalable sur Form Requests** : évite l'exposition des règles de validation aux utilisateurs non autorisés (`403` immédiat).
- **Protection des adhésions** : impossible de supprimer, suspendre ou rétrograder le dernier `owner` actif ; un `admin` ne peut ni promouvoir quelqu'un en `owner` ni modifier un `owner`.
- **Sécurité des tickets QR & PII** : stockage SHA-256 uniquement, `token_hash` masqué, consultation publique filtrée par `PublicTicketResource` / `PublicParticipantResource` / `PublicEventResource` (zéro `email`, `phone`, `organization_id`, `token_hash`).
- **Normalisation email à la connexion/inscription** : `strtolower(trim($email))` appliqué de façon homogène dans `AuthController` et `RegistrationController`.
- **Masquage des exceptions 500** : `AuthController@register` ne retourne plus `$e->getMessage()`.

---

## 5. Endpoints API disponibles (`/api/v1`)

Total : **50 routes enregistrées** (`php artisan route:list`), dont **45 routes API `/api/v1`** :

- **Publics :**
  - `POST /api/v1/auth/register` *(throttle: `auth-register`)*
  - `POST /api/v1/auth/login` *(throttle: `auth-login`)*
  - `GET /api/v1/public/events`, `GET /api/v1/public/events/{event}` *(throttle: `ticket-lookup`)*
  - `GET /api/v1/events/{event}/form` *(throttle: `ticket-lookup`, ouvert uniquement si événement publié/visible/futur)*
  - `POST /api/v1/events/{event}/register` *(throttle: `public-registration`)*
  - `GET /api/v1/tickets/{token}` *(throttle: `ticket-lookup`)*
- **Privés (`auth:sanctum` sans `X-Organization-Id`) :**
  - `POST /api/v1/auth/logout`, `GET /api/v1/user`
  - `GET|POST /api/v1/organizations`, `GET|PUT|PATCH|DELETE /api/v1/organizations/{organization}`
- **Privés tenant-scoped (`auth:sanctum` + `organization.context` avec `X-Organization-Id`) :**
  - `GET|POST /api/v1/memberships`, `PUT|PATCH|DELETE /api/v1/memberships/{membership}`
  - `GET|POST /api/v1/events`, `GET|PUT|PATCH|DELETE /api/v1/events/{event}`
  - `GET /api/v1/events/{event}/form/manage`, `POST /api/v1/events/{event}/form`
  - `GET /api/v1/events/{event}/registrations`, `POST /api/v1/registrations/{registration}/cancel`
  - `GET /api/v1/participants`, `GET /api/v1/participants/{participant}`
  - `GET /api/v1/events/{event}/tickets`, `POST /api/v1/tickets/{ticket}/revoke`
  - `GET /api/v1/events/{event}/check-ins`, `POST /api/v1/events/{event}/check-in` *(throttle: `checkin`)*
  - `GET|POST /api/v1/gates`, `GET|PUT|PATCH|DELETE /api/v1/gates/{gate}`
  - `GET|POST /api/v1/devices`, `GET|PUT|PATCH|DELETE /api/v1/devices/{device}`
  - `GET /api/v1/events/{event}/stats`
  - `GET /api/v1/audit-logs`

---

## 6. Migrations et état des bases de données

- **Base de tests `eventpass_test` (MariaDB `13.1.2-MariaDB`) :**
  - `DB_CONNECTION=mysql DB_DATABASE=eventpass_test php artisan migrate:status` -> **23 / 23 migrations `[1] Ran`**, `29` tables `InnoDB` (`utf8mb4_unicode_ci`).
- **Base principale `eventpass_db` (préservée intacte) :**
  - `php artisan migrate:status` -> **22 migrations `[1] Ran`**, **1 migration `Pending`** (`2026_12_05_165109_create_personal_access_tokens_table`), `28` tables existantes non modifiées.
- [.env](file:///home/zohair/Documents/appEventPass/backend/.env) et [phpunit.xml](file:///home/zohair/Documents/appEventPass/backend/phpunit.xml) n'ont pas été modifiés.

---

## 7. Tests exécutés et résultats exacts

Commandes exécutées après les dernières modifications :

1. **Vérification syntaxique PHP (`find app routes tests -name '*.php' -exec php -l {} \;`) :** `ALL_PHP_SYNTAX_OK` (0 erreur).
2. **Laravel Pint (`./vendor/bin/pint --test tests/ app/ routes/api.php`) :** `{"tool":"pint","result":"passed"}`.
3. **`php artisan route:list` :** code de sortie `0`, **50 routes** résolues sans erreur.
4. **`DB_CONNECTION=mysql DB_DATABASE=eventpass_test php artisan migrate:status` :** code de sortie `0`, **23/23 migrations `Ran`**.
5. **PHPUnit sur MariaDB (`DB_CONNECTION=mysql DB_DATABASE=eventpass_test php artisan test --testdox`) :**
   - **35 tests exécutés, 35 réussis, 0 échoué (314 assertions, 10 300 ms)** :
     - `AuditLogAndNotificationTest` (2)
     - `AuthTest` (4)
     - `CheckInTest` (3)
     - `DynamicFormAndRateLimitTest` (2)
     - `EventAndRolePermissionsTest` (3)
     - `ExampleTest` Feature & Unit (2)
     - `MembershipTest` (3)
     - `OrganizerEndpointsTest` (3)
     - `OrganizationMultiTenancyTest` (7)
     - `RegistrationAndTicketTest` (6)

---

## 8. Éventuels problèmes restants

1. **Migration Sanctum en attente sur `eventpass_db` :** `2026_12_05_165109_create_personal_access_tokens_table` reste `Pending` sur `eventpass_db` (non exécutée volontairement sans votre feu vert).
2. **Configuration locale `phpunit.xml` & `pdo_sqlite` :** `phpunit.xml` cible par défaut `sqlite :memory:`, alors que `pdo_sqlite` est commenté dans `/etc/php/php.ini`. Pour exécuter les tests sur cette machine, il faut soit cibler `eventpass_test` (`DB_CONNECTION=mysql DB_DATABASE=eventpass_test`), soit activer `pdo_sqlite`/`sqlite3`.
3. **Configuration CORS :** aucun fichier `config/cors.php` personnalisé n'a encore été publié/ajusté pour les origines du futur Frontend React (ex: `http://localhost:5173` / `http://localhost:3000`).
4. **Détails mineurs SQL :** index redondant `tickets_token_hash_index` sur `tickets.token_hash` ; colonnes optionnelles sans contrainte FK SQL (`form_submissions.participant_id`, `registrations.category_id`, `check_ins.gate_id/device_id/agent_id`, `audit_logs.actor_id`).

---

## 9. Tâches nécessaires avant de commencer le Frontend React + TypeScript

1. **Appliquer la migration Sanctum sur `eventpass_db`** (une fois validée par vos soins) :
   ```bash
   cd backend && php artisan migrate
   ```
2. **Configurer CORS (`config/cors.php`)** pour autoriser l'origine du serveur de dev React (ex. `http://localhost:5173`) et les headers `Authorization`, `Content-Type`, `X-Organization-Id`.
3. **Générer ou importer le client TypeScript depuis [openapi.yaml](file:///home/zohair/Documents/appEventPass/backend/openapi.yaml)** (ex. `openapi-typescript`) pour typer les réponses paginées, erreurs `422` et DTOs.
4. **Créer un seeder de démonstration** (compte `owner`, organisation, événement publié, portes/scanners) si souhaité pour faciliter le développement UI local.

---

## 10. Commandes nécessaires pour lancer le Backend localement

```bash
# 1. Vérifier que MariaDB est démarré
sudo systemctl status mariadb

# 2. Se placer dans le dossier backend
cd /home/zohair/Documents/appEventPass/backend

# 3. Vérifier l'état des migrations sur eventpass_db
php artisan migrate:status

# 4. (Après votre validation) Appliquer uniquement la migration Sanctum pendante sur eventpass_db
php artisan migrate

# 5. Démarrer le serveur API Laravel
php artisan serve --host=127.0.0.1 --port=8000

# 6. Lancer les tests automatisés sur la base dédiée MariaDB eventpass_test
DB_CONNECTION=mysql DB_DATABASE=eventpass_test php artisan test
```
