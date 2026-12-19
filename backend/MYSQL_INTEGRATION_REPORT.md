# MySQL / MariaDB Integration Report — EventPass AI

**Date de validation :** 2026-12-05  
**Verdict final :** **VALIDÉ** *(validation complète exécutée sur `13.1.2-MariaDB` via la base dédiée `eventpass_test`, sans aucune modification de `eventpass_db`, `.env` ou `phpunit.xml`)*

---

## 1. Version de MariaDB et configuration utilisée

- **Version réelle du serveur (`SELECT VERSION()`) :** `13.1.2-MariaDB`
- **Hôte / Port :** `127.0.0.1:3306`
- **Base utilisée pour la validation :** `eventpass_test` (base dédiée créée et autorisée pour `laravell_user`@`127.0.0.1`)
- **Base de développement (`eventpass_db`) :** préservée intacte (`28` tables, `22` migrations enregistrées, table `personal_access_tokens` non créée).
- **Preuve d'exécution réelle sur MariaDB (et non SQLite) :**
  - `extension_loaded('pdo_sqlite') === false` (`PDO_SQLITE_LOADED=no`).
  - `DB::connection()` résolu durant les commandes : `conn=mysql`, `driver=mysql`, `database=eventpass_test`.
  - [backend/.env](file:///home/zohair/Documents/appEventPass/backend/.env) et [backend/phpunit.xml](file:///home/zohair/Documents/appEventPass/backend/phpunit.xml) n'ont pas été modifiés (surcharge via `DB_CONNECTION=mysql DB_DATABASE=eventpass_test`).

---

## 2. État de connexion

- **Connexion `laravell_user`@`127.0.0.1` -> `eventpass_test` :** **SUCCÈS**
- **Privilèges vérifiés (`SHOW GRANTS FOR CURRENT_USER()`) :**
  - `GRANT ALL PRIVILEGES ON 'eventpass_db'.* TO 'laravell_user'@'127.0.0.1'`
  - `GRANT ALL PRIVILEGES ON 'eventpass_test'.* TO 'laravell_user'@'127.0.0.1'`

---

## 3. Résultat des migrations sur `eventpass_test`

Commande exécutée :
`DB_CONNECTION=mysql DB_DATABASE=eventpass_test php artisan migrate --force`

- **Résultat :** **23 / 23 migrations exécutées avec succès** (Batch `[1] Ran` dans `php artisan migrate:status`), incluant :
  - les 3 migrations Laravel de base (`users`, `cache`, `jobs`) ;
  - les 19 migrations métier EventPass AI (`organizations`, `memberships`, `roles`, `events`, `event_categories`, `registration_forms`, `form_submissions`, `participants`, `registrations`, `tickets`, `gates`, `scanner_devices`, `check_ins`, `event_sessions`, `session_registrations`, `notifications`, `certificates`, `audit_logs`, `ai_usage`) ;
  - la migration Sanctum (`2026_12_05_165109_create_personal_access_tokens_table`).
- **Tables créées dans `eventpass_test` :** `29` tables au total, toutes en moteur `InnoDB` et collation `utf8mb4_unicode_ci`.

---

## 4. Résultat des tests automatisés sur MariaDB (`eventpass_test`)

Commande exécutée :
`DB_CONNECTION=mysql DB_DATABASE=eventpass_test php artisan test --testdox`

- **Résultat exact :** **29 tests exécutés, 29 réussis, 0 échoué (254 assertions, durée 8 812 ms)** :
  - `AuditLogAndNotificationTest` : 2/2 réussis
  - `AuthTest` : 4/4 réussis
  - `CheckInTest` : 3/3 réussis (dont prévention des doubles check-in, billets révoqués/invalides, isolation inter-événements et inter-organisations)
  - `DynamicFormAndRateLimitTest` : 2/2 réussis
  - `EventAndRolePermissionsTest` : 3/3 réussis
  - `OrganizationMultiTenancyTest` : 7/7 réussis (isolation stricte, rejet de `X-Organization-Id` étranger, changement de contexte multi-org sans fuite)
  - `RegistrationAndTicketTest` : 6/6 réussis (hachage SHA-256 des tokens QR, révocation, capacité, doublons, protection des événements non publiés/masqués/terminés)
  - `ExampleTest` (Feature & Unit) : 2/2 réussis

---

## 5. Vérification des contraintes, relations, transactions et `lockForUpdate()`

Vérifications directes exécutées sur `eventpass_test` (`13.1.2-MariaDB` InnoDB) :

- **Clés étrangères :** `33` contraintes `FOREIGN KEY` présentes dans `information_schema.TABLE_CONSTRAINTS` ; l'insertion d'un événement avec un `organization_id` inexistant (`99999999`) est bien rejetée par MariaDB (`FK_ENFORCED=yes`).
- **Index & Contraintes d'unicité :** index uniques actifs sur `users.email`, `organizations.slug`, `memberships(organization_id, user_id)`, `participants(organization_id, email)`, `tickets.token_hash`, `personal_access_tokens.token`, `certificates.verification_code`.
- **Colonnes JSON & ENUM :** stockage `longtext` + validation JSON applicative et colonnes `enum` validées sans erreur en mode strict MariaDB (`strict => true`).
- **Transactions & `lockForUpdate()` :**
  - `DB::beginTransaction()` + `Event::whereKey(...)->lockForUpdate()->first()` exécuté avec succès sur InnoDB (`LOCK_FOR_UPDATE_OK=yes`).
  - `DB::rollBack()` vérifié (`TX_ROLLBACK_VERIFIED=yes` : aucune ligne persistée après rollback).
  - Les flux transactionnels `RegistrationController@store` (capacité + doublons) et `CheckInController@scan` (verrouillage billet + prévention double check-in) passent intégralement sur MariaDB.

---

## 6. Problèmes de compatibilité et corrections effectuées

- **Incompatibilités bloquantes sur MariaDB 13.1.2 :** **Aucune** — les 23 migrations, les 29 tests PHPUnit et les vérifications InnoDB ont tous réussi sans modification du code applicatif ni contournement.
- **Modifications de fichiers effectuées dans cette étape :** uniquement la mise à jour de ce rapport [MYSQL_INTEGRATION_REPORT.md](file:///home/zohair/Documents/appEventPass/backend/MYSQL_INTEGRATION_REPORT.md) (`eventpass_db`, `.env` et `phpunit.xml` sont restés inchangés).

---

## 7. Risques restants et points d'attention

1. **Migration `personal_access_tokens` encore `Pending` sur `eventpass_db` :**
   - `eventpass_db` contient toujours `28` tables / `22` migrations (table `personal_access_tokens` absente car `php artisan migrate` n'y a pas été exécuté conformément à la consigne). Il faudra l'appliquer sur `eventpass_db` avant d'utiliser l'authentification Sanctum sur l'environnement de développement.
2. **Configuration par défaut de `phpunit.xml` :**
   - `phpunit.xml` conserve `DB_CONNECTION=sqlite` / `DB_DATABASE=:memory:`. Sur cette machine, `pdo_sqlite` est désactivé dans `/etc/php/php.ini`, donc l'exécution sur MariaDB nécessite de passer `DB_CONNECTION=mysql DB_DATABASE=eventpass_test` dans l'environnement de la commande.
3. **Points mineurs du schéma SQL (non bloquants) :**
   - Index redondant `tickets_token_hash_index` en plus de `tickets_token_hash_unique`.
   - Quelques clés référentielles optionnelles (`form_submissions.participant_id`, `registrations.category_id`, `check_ins.gate_id`/`device_id`/`agent_id`, `audit_logs.actor_id`) n'ont pas de contrainte `FOREIGN KEY` SQL (validées au niveau applicatif).

---

## 8. Verdict final

**VALIDÉ** — Le Backend EventPass AI est validé sur **MariaDB `13.1.2-MariaDB`** (`eventpass_test` : 23/23 migrations appliquées, 29/29 tests PHPUnit réussis avec 254 assertions, contraintes InnoDB, transactions, `lockForUpdate()`, multi-tenancy et prévention des doubles check-in confirmés).
