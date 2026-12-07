/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "#/i18n/client";
import thMessages from "../../../messages/th.json";
import { Sidebar, SidebarProvider, SidebarTrigger } from "./sidebar";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
afterEach(cleanup);

describe("mobile sidebar", () => {
  it("offers a translated close action and restores the trigger after dismissal", async () => {
    render(<I18nProvider locale="th" messages={thMessages}><SidebarProvider><SidebarTrigger aria-label="Open menu" /><Sidebar><a href="/th/seller">Shop</a></Sidebar></SidebarProvider></I18nProvider>);
    const trigger = screen.getByRole("button", { name: "Open menu" });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: thMessages.ui.sidebar })).toBeTruthy();
    const close = screen.getByRole("button", { name: thMessages.ui.close });
    expect(close.getAttribute("hidden")).toBeNull();
    fireEvent.click(close);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });
});
