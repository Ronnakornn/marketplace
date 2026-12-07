/**
 * @vitest-environment jsdom
 */
import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { headers } from "next/headers";
import AppChrome from "./AppChrome";

vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("#/components/Header", () => ({ default: () => <div data-testid="site-header" /> }));
vi.mock("#/components/Footer", () => ({ default: () => <div data-testid="site-footer" /> }));

afterEach(() => cleanup());

async function renderPath(pathname: string) {
  vi.mocked(headers).mockResolvedValue(new Headers({ "x-pathname": pathname }) as never);
  render(await AppChrome({ children: <div>Auth content</div> }));
}

describe("AppChrome routes with their own layout", () => {
  it.each(["/th/forgot-password", "/th/verify-email", "/th/support", "/en/support/new", "/th/support/ticket-1", "/th/coins", "/en/creator", "/th/deals"])(
    "keeps %s inside its own layout",
    async (pathname) => {
      await renderPath(pathname);

      expect(screen.getByText("Auth content")).toBeTruthy();
      expect(screen.queryByTestId("site-header")).toBeNull();
      expect(screen.queryByTestId("site-footer")).toBeNull();
    },
  );
});
