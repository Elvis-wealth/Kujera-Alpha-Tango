-- ============================================================================
-- Kujera: authentication & email-verification SECURITY DEFINER functions
-- (FR-17 sign-up with 6-digit code, FR-18 login & password reset)
--
-- READY-FILE ONLY. The project maintainer applies this to the database.
--
-- The app connects as `kujera_app`, which has no grants on the closed tables.
-- These SECURITY DEFINER functions run with their owner's privileges, so the
-- app reads/writes identity and closed tables only through them.
--
-- Notes:
--   * IDs use gen_random_uuid() (PostgreSQL 13+ core), not Prisma's cuid().
--   * New accounts get a 30-day trial: STARTER tier, 0 members, amount 0, PAID.
-- ============================================================================

-- ============================================================================
-- Login and password reset (FR-18)
-- ============================================================================

-- Returns a user by email for sign-in. The identity table is closed to the app
-- role, so this SECURITY DEFINER function is the only way to read it pre-session.
CREATE OR REPLACE FUNCTION auth_user_by_email(p_email text)
RETURNS TABLE (
  id text,
  email text,
  password_hash text,
  failed_password_count int,
  locked_until timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT "id", "email", "passwordHash", "failedPasswordCount", "lockedUntil"
  FROM "User"
  WHERE email = p_email;
$$;

-- Records a successful or failed sign-in attempt (lockout: 5 failures -> 15 min).
CREATE OR REPLACE FUNCTION auth_record_login_attempt(p_email text, p_success boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_success THEN
    UPDATE "User"
    SET "failedPasswordCount" = 0, "lockedUntil" = NULL
    WHERE email = p_email;
  ELSE
    UPDATE "User"
    SET "failedPasswordCount" = "failedPasswordCount" + 1,
        "lockedUntil" = CASE
          WHEN "failedPasswordCount" + 1 >= 5 THEN now() + interval '15 minutes'
          ELSE "lockedUntil"
        END
    WHERE email = p_email;
  END IF;
  RETURN true;
END;
$$;

-- Returns the OWNER staff row's organisation and staff id for a user (MVP login:
-- the owner signs into their own space). Null when the user is not an owner.
CREATE OR REPLACE FUNCTION auth_owner_context(p_user_id text)
RETURNS TABLE (organisation_id text, staff_id text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT "organisationId", "id"
  FROM "Staff"
  WHERE "userId" = p_user_id AND role = 'OWNER' AND active = true
  ORDER BY "createdAt" ASC
  LIMIT 1;
$$;

-- Creates a session row. Only the token hash is stored.
CREATE OR REPLACE FUNCTION auth_create_session(
  p_token_hash text,
  p_user_id text,
  p_organisation_id text,
  p_acting_as text,
  p_staff_id text,
  p_expires_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO "Session" (
    "id", "tokenHash", "userId", "organisationId", "actingAs", "staffId", "expiresAt"
  )
  VALUES (
    gen_random_uuid()::text, p_token_hash, p_user_id, p_organisation_id,
    p_acting_as::"SessionRole", p_staff_id, p_expires_at
  );
  RETURN true;
END;
$$;

-- Creates a single-use password-reset token for an email that has a login,
-- cancelling any earlier unused reset tokens. Returns whether the email has a
-- login (the screen always answers the same regardless).
CREATE OR REPLACE FUNCTION auth_request_reset(
  p_email text,
  p_token_hash text,
  p_expires_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id text;
BEGIN
  SELECT id INTO v_user_id FROM "User" WHERE email = p_email;

  IF v_user_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE "AuthToken"
  SET "cancelledAt" = now()
  WHERE email = p_email
    AND purpose = 'PASSWORD_RESET'
    AND "usedAt" IS NULL
    AND "cancelledAt" IS NULL;

  INSERT INTO "AuthToken" ("id", "purpose", "userId", "email", "tokenHash", "expiresAt")
  VALUES (gen_random_uuid()::text, 'PASSWORD_RESET', v_user_id, p_email, p_token_hash, p_expires_at);

  RETURN true;
END;
$$;

-- ============================================================================
-- Email verification (6-digit code) — sign-up now creates the account
-- immediately and verifies the email afterwards (FR-17 revision).
-- ============================================================================

-- Resolves a session token, returning the user, whether their email is verified,
-- and their organisation/role. Identity tables are closed to the app role.
CREATE OR REPLACE FUNCTION auth_session(p_token_hash text)
RETURNS TABLE (
  session_id text,
  user_id text,
  email text,
  email_verified boolean,
  organisation_id text,
  member_id text,
  staff_id text,
  role text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s."id", s."userId", u.email, (u."emailVerifiedAt" IS NOT NULL),
         s."organisationId", s."memberId", s."staffId", s."actingAs"::text
  FROM "Session" s
  JOIN "User" u ON u."id" = s."userId"
  WHERE s."tokenHash" = p_token_hash
    AND s."revokedAt" IS NULL
    AND s."expiresAt" > now();
$$;

-- Creates a space account immediately (organisation, first location, owner user,
-- OWNER staff row and trial invoice). The email is NOT yet verified.
CREATE OR REPLACE FUNCTION auth_create_account(
  p_space_name text,
  p_owner_name text,
  p_email text,
  p_password_hash text
)
RETURNS TABLE (organisation_id text, user_id text, staff_id text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id      text := gen_random_uuid()::text;
  v_location_id text := gen_random_uuid()::text;
  v_user_id     text := gen_random_uuid()::text;
  v_staff_id    text := gen_random_uuid()::text;
  v_slug        text;
BEGIN
  IF EXISTS (SELECT 1 FROM "User" WHERE email = p_email) THEN
    RAISE EXCEPTION 'EMAIL_ALREADY_EXISTS';
  END IF;

  v_slug := lower(regexp_replace(trim(p_space_name), '[^a-z0-9]+', '-', 'g'));
  v_slug := trim(both '-' from v_slug);
  IF v_slug = '' THEN v_slug := 'space'; END IF;
  IF EXISTS (SELECT 1 FROM "Organisation" WHERE slug = v_slug) THEN
    v_slug := v_slug || '-' || substr(gen_random_uuid()::text, 1, 4);
  END IF;

  INSERT INTO "Organisation" ("id", "name", "slug", "dpaSignedAt", "createdAt")
  VALUES (v_org_id, p_space_name, v_slug, now(), now());

  INSERT INTO "Location" ("id", "organisationId", "name", "createdAt")
  VALUES (v_location_id, v_org_id, p_space_name, now());

  INSERT INTO "User" ("id", "email", "passwordHash", "createdAt")
  VALUES (v_user_id, p_email, p_password_hash, now());

  INSERT INTO "Staff" ("id", "organisationId", "userId", "displayName", "role", "createdAt")
  VALUES (v_staff_id, v_org_id, v_user_id, p_owner_name, 'OWNER', now());

  INSERT INTO "SubscriptionInvoice" (
    "id", "organisationId", "locationId", "tier", "activeMemberCount",
    "periodStart", "periodEnd", "amountKobo", "status", "isTrial", "paidAt", "createdAt"
  )
  VALUES (
    gen_random_uuid()::text, v_org_id, v_location_id, 'STARTER', 0,
    (now() at time zone 'Africa/Lagos')::date,
    (now() at time zone 'Africa/Lagos')::date + 30,
    0, 'PAID', true, now(), now()
  );

  INSERT INTO "AuditLog" (
    "id", "organisationId", "actorUserId", "action", "recordType", "recordId", "at"
  )
  VALUES (
    gen_random_uuid()::text, v_org_id, v_user_id, 'signup.create', 'Organisation', v_org_id, now()
  );

  RETURN QUERY SELECT v_org_id, v_user_id, v_staff_id;
END;
$$;

-- Stores a single-use email-verification code (hashed). Cancels earlier codes.
CREATE OR REPLACE FUNCTION auth_create_email_verification(
  p_user_id text,
  p_email text,
  p_code_hash text,
  p_expires_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE "AuthToken"
  SET "cancelledAt" = now()
  WHERE "userId" = p_user_id
    AND purpose = 'EMAIL_VERIFICATION'
    AND "usedAt" IS NULL
    AND "cancelledAt" IS NULL;

  INSERT INTO "AuthToken" ("id", "purpose", "userId", "email", "tokenHash", "expiresAt")
  VALUES (gen_random_uuid()::text, 'EMAIL_VERIFICATION', p_user_id, p_email, p_code_hash, p_expires_at);

  RETURN true;
END;
$$;

-- Verifies the code and marks the user's email verified. Returns true on success.
CREATE OR REPLACE FUNCTION auth_verify_email(p_user_id text, p_code_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token_id text;
BEGIN
  SELECT "id" INTO v_token_id
  FROM "AuthToken"
  WHERE "userId" = p_user_id
    AND purpose = 'EMAIL_VERIFICATION'
    AND "tokenHash" = p_code_hash
    AND "usedAt" IS NULL
    AND "cancelledAt" IS NULL
    AND "expiresAt" > now()
  LIMIT 1;

  IF v_token_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE "AuthToken" SET "usedAt" = now() WHERE "id" = v_token_id;
  UPDATE "User" SET "emailVerifiedAt" = now() WHERE "id" = p_user_id;

  RETURN true;
END;
$$;
