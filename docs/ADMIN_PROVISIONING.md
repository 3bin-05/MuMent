# µMENT — Manual Administrator Provisioning & Revocation

**Critical Rule**: µMENT supports strictly two application roles: `user` and `admin`. Every new account registered through WorkOS AuthKit always receives `role = 'user'`. There is NO administrator registration page, NO email allowlist, NO promotion API, and NO role-management UI.

## 1. How a Coordinator Becomes an Administrator
1. The coordinator visits µMENT (`/register` or `/login`) and signs in normally with Google via WorkOS AuthKit.
2. µMENT creates a standard account in Turso with `role = 'user'`.
3. An authorized database operator opens the Turso database (`turso db shell <db-name>` or Turso Dashboard SQL Console).
4. Locate the verified account and confirm BOTH the `email` and immutable `workos_user_id`:
   ```sql
   SELECT
       id,
       full_name,
       email,
       workos_user_id,
       role,
       account_status
   FROM users
   WHERE normalized_email = 'coordinator@sbce.ac.in';
   ```
5. Promote the account using its confirmed internal `id`:
   ```sql
   UPDATE users
   SET
       role = 'admin',
       updated_at = CURRENT_TIMESTAMP
   WHERE id = 'CONFIRMED_INTERNAL_USER_ID'
     AND role = 'user';
   ```
   Verify that exactly 1 row was updated (`SELECT changes();` or re-run the `SELECT` lookup).
6. The coordinator refreshes µMENT (or signs out and back in). On the next `/api/me` call, the updated `admin` role is retrieved from Turso and preserved across all future logins.

## 2. How to Revoke Administrator Privileges
1. Locate the account in Turso and confirm `id` and `workos_user_id`.
2. Demote back to `user`:
   ```sql
   UPDATE users
   SET
       role = 'user',
       updated_at = CURRENT_TIMESTAMP
   WHERE id = 'CONFIRMED_INTERNAL_USER_ID'
     AND role = 'admin';
   ```
3. Verify the change:
   - Every `/api/admin/*` endpoint re-reads `role` from Turso per request.
   - Even if the demoted coordinator still holds an active WorkOS session, subsequent requests to `/api/admin/*` immediately return `403 ADMIN_REQUIRED`.
   - Test with an active session token against `GET /api/admin/overview` to confirm `403`.

## 3. Operational Governance & Limitations
- Direct Turso database queries do not pass through the application's HTTP `audit_logs` middleware.
- Restrict Turso database write credentials strictly to designated infrastructure operators.
- Maintain an external operational provisioning log recording who approved each promotion/revocation, the confirmed `workos_user_id`, and UTC timestamp.
- Require MFA on WorkOS and Google accounts for all promoted coordinators.
