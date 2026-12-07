import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "#/i18n/client";
import enMessages from "../../../../messages/en.json";
import thMessages from "../../../../messages/th.json";
import AdminProfilePage from "./page";

const mocks = vi.hoisted(() => ({ requireAdmin: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("#/lib/auth-server", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("#/features/admin/components/AdminSpaceCat", () => ({ AdminSpaceCat: () => null }));

afterEach(() => {
  vi.clearAllMocks();
});

describe("admin profile", () => {
  it.each(["th", "en"] as const)("renders the authenticated %s profile using leaf translations", async (locale) => {
    mocks.requireAdmin.mockResolvedValue({
      user: { id: "admin-1", name: "Administrator", email: "admin@example.test", role: "ADMIN", createdAt: "2026-10-13T00:00:00.000Z", updatedAt: "invalid-date" },
      session: {},
    });
    const messages = locale === "th" ? thMessages : enMessages;
    const page = await AdminProfilePage({ params: Promise.resolve({ locale }) });
    const html = renderToStaticMarkup(<I18nProvider locale={locale} messages={messages}>{page}</I18nProvider>);

    expect(mocks.requireAdmin).toHaveBeenCalledOnce();
    expect(html).toContain(`>${messages.admin.access.permissions}</`);
    expect(html).toContain("admin@example.test");
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html.split(messages.admin.profile.notAvailable)).toHaveLength(4);
    expect(html).toContain(locale === "th" ? "13 ต.ค. 2569 07:00" : "Oct 13, 2026, 7:00 AM");
  });
});
