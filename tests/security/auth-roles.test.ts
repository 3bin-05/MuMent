// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSignedTestJwt, createTestHarness, type TestHarness } from "../helpers/test-db";

describe("Authentication & Database-Controlled Role Security (15 Mandatory Tests)", () => {
  let h: TestHarness;

  beforeEach(async () => {
    h = await createTestHarness();
  });

  afterEach(() => {
    h.client.close();
  });

  it("1 & 2. First registered account and subsequent accounts ALWAYS receive role 'user'", async () => {
    const firstJwt = await createSignedTestJwt({
      sub: "workos_first_user",
      email: "first@sbce.ac.in",
    });
    const res1 = await h.api("GET", "/api/me", { token: firstJwt });
    expect(res1.status).toBe(200);
    const data1 = (await res1.json()) as { user: { role: string } };
    expect(data1.user.role).toBe("user");

    const secondJwt = await createSignedTestJwt({
      sub: "workos_second_user",
      email: "second@sbce.ac.in",
    });
    const res2 = await h.api("GET", "/api/me", { token: secondJwt });
    expect(res2.status).toBe(200);
    const data2 = (await res2.json()) as { user: { role: string } };
    expect(data2.user.role).toBe("user");
  });

  it("3. Registration request containing role: 'admin' is rejected and cannot elevate privileges", async () => {
    const jwt = await createSignedTestJwt({
      sub: "workos_attacker_1",
      email: "attacker1@sbce.ac.in",
    });
    await h.api("GET", "/api/me", { token: jwt });

    const regRes = await h.api("POST", "/api/register", {
      token: jwt,
      body: {
        fullName: "Attacker",
        department: "Computer Science & Engineering (CSE)",
        division: "A",
        muId: "attacker1@mulearn",
        linkedinUrl: "https://www.linkedin.com/in/attacker1",
        rulesAcknowledged: true,
        role: "admin",
      },
    });
    expect(regRes.status).toBe(400);

    const meRes = await h.api("GET", "/api/me", { token: jwt });
    const meData = (await meRes.json()) as { user: { role: string } };
    expect(meData.user.role).toBe("user");
  });

  it("4. Normal user cannot promote themselves through PATCH /api/me profile editing", async () => {
    const jwt = await createSignedTestJwt({
      sub: "workos_student_edit",
      email: "student.edit@sbce.ac.in",
    });
    await h.api("GET", "/api/me", { token: jwt });

    const patchRes = await h.api("PATCH", "/api/me", {
      token: jwt,
      body: { fullName: "Student Edit", role: "admin" },
    });
    expect(patchRes.status).toBe(400);

    const meRes = await h.api("GET", "/api/me", { token: jwt });
    const meData = (await meRes.json()) as { user: { role: string } };
    expect(meData.user.role).toBe("user");
  });

  it("5, 6 & 7. Manual DB promotion grants admin access and survives sign-out/sign-in & re-sync", async () => {
    const jwt1 = await createSignedTestJwt({
      sub: "workos_coord_1",
      email: "coordinator@sbce.ac.in",
    });
    const initRes = await h.api("GET", "/api/me", { token: jwt1 });
    const initData = (await initRes.json()) as { user: { id: string; role: string } };
    expect(initData.user.role).toBe("user");

    // Initially blocked from admin endpoint
    const blockedRes = await h.api("GET", "/api/admin/overview", { token: jwt1 });
    expect(blockedRes.status).toBe(403);

    // Manual Turso database promotion
    await h.client.execute({
      sql: "UPDATE users SET role = 'admin', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND role = 'user';",
      args: [initData.user.id],
    });

    // Now authorized
    const adminRes = await h.api("GET", "/api/admin/overview", { token: jwt1 });
    expect(adminRes.status).toBe(200);

    // Sign out and sign back in (fresh JWT) -> role must remain 'admin'
    const jwt2 = await createSignedTestJwt({
      sub: "workos_coord_1",
      email: "coordinator@sbce.ac.in",
      name: "Coordinator Updated Name",
    });
    const meAfterRelogin = await h.api("GET", "/api/me", { token: jwt2 });
    const meData = (await meAfterRelogin.json()) as { user: { role: string } };
    expect(meData.user.role).toBe("admin");

    const adminResAfterRelogin = await h.api("GET", "/api/admin/overview", { token: jwt2 });
    expect(adminResAfterRelogin.status).toBe(200);
  });

  it("8 & 9. Manual DB demotion revokes admin access immediately even with existing valid JWT session", async () => {
    const jwt = await createSignedTestJwt({
      sub: "workos_coord_2",
      email: "coord2@sbce.ac.in",
    });
    const initData = (await (await h.api("GET", "/api/me", { token: jwt })).json()) as {
      user: { id: string };
    };

    await h.client.execute({
      sql: "UPDATE users SET role = 'admin' WHERE id = ?;",
      args: [initData.user.id],
    });
    expect((await h.api("GET", "/api/admin/overview", { token: jwt })).status).toBe(200);

    // Demote directly in database while keeping the EXACT same JWT active
    await h.client.execute({
      sql: "UPDATE users SET role = 'user' WHERE id = ? AND role = 'admin';",
      args: [initData.user.id],
    });

    const denied = await h.api("GET", "/api/admin/overview", { token: jwt });
    expect(denied.status).toBe(403);
  });

  it("10, 11 & 12. Ordinary students cannot access admin APIs or override role with forged headers", async () => {
    const studentJwt = await createSignedTestJwt({
      sub: "workos_student_plain",
      email: "plain@sbce.ac.in",
    });
    await h.api("GET", "/api/me", { token: studentJwt });

    const res = await h.api("GET", "/api/admin/participants", {
      token: studentJwt,
      headers: {
        "X-User-Role": "admin",
        "X-Admin": "true",
      },
    });
    expect(res.status).toBe(403);

    // Prohibited role-management endpoints must not exist
    expect((await h.api("POST", "/api/admin/promote", { token: studentJwt, body: {} })).status).toBe(
      404
    );
    expect(
      (await h.api("POST", "/api/admin/create-admin", { token: studentJwt, body: {} })).status
    ).toBe(404);
  });

  it("13. Unverified email cannot impersonate an existing administrator", async () => {
    const adminJwt = await createSignedTestJwt({
      sub: "workos_real_admin",
      email: "realadmin@sbce.ac.in",
    });
    const adminMe = (await (await h.api("GET", "/api/me", { token: adminJwt })).json()) as {
      user: { id: string };
    };
    await h.client.execute({
      sql: "UPDATE users SET role = 'admin' WHERE id = ?;",
      args: [adminMe.user.id],
    });

    const spoofJwt = await createSignedTestJwt({
      sub: "workos_different_sub",
      email: "realadmin@sbce.ac.in",
      emailVerified: false,
    });
    const spoofRes = await h.api("GET", "/api/me", { token: spoofJwt });
    expect(spoofRes.status).toBe(401);
  });

  it("14. Concurrent duplicate first-time registrations do not create duplicate users", async () => {
    const jwt = await createSignedTestJwt({
      sub: "workos_race_user",
      email: "race@sbce.ac.in",
    });

    const [r1, r2, r3] = await Promise.all([
      h.api("GET", "/api/me", { token: jwt }),
      h.api("GET", "/api/me", { token: jwt }),
      h.api("GET", "/api/me", { token: jwt }),
    ]);

    expect([r1.status, r2.status, r3.status]).toEqual([200, 200, 200]);

    const countRow = await h.client.execute({
      sql: "SELECT COUNT(*) as c FROM users WHERE workos_user_id = ?;",
      args: ["workos_race_user"],
    });
    expect(Number(countRow.rows[0]?.["c"])).toBe(1);
  });

  it("15. Invalid database role values are rejected by SQLite CHECK constraint", async () => {
    await expect(
      h.client.execute({
        sql: `INSERT INTO users (id, workos_user_id, email, normalized_email, role)
              VALUES ('u-bad', 'w-bad', 'bad@sbce.ac.in', 'bad@sbce.ac.in', 'superadmin');`,
        args: [],
      })
    ).rejects.toThrow();
  });
});
