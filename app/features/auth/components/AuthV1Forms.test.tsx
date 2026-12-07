/**
 * @vitest-environment jsdom
 */
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { type ReactElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render as testingRender, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChangePasswordForm, ForgotPasswordForm, ResetPasswordForm, VerifyEmailForm } from "./AuthV1Forms";
import { changePassword, completePasswordReset, requestPasswordResetOtp, verifyEmailOtp } from "#/features/auth/api";
import { I18nProvider } from "#/i18n/client";
import enMessages from "../../../../messages/en.json";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _prefetch, ...props }: { href: string; children: ReactNode; prefetch?: boolean }) => <a href={href} {...props}>{children}</a>,
}));

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams("email=user@example.com"),
}));

vi.mock("#/features/auth/api", () => ({
  changePassword: vi.fn(),
  completePasswordReset: vi.fn(),
  requestPasswordResetOtp: vi.fn(),
  resendEmailVerification: vi.fn(),
  verifyEmailOtp: vi.fn(),
}));

function render(ui: ReactElement) {
  return testingRender(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}><I18nProvider locale="en" messages={enMessages} fallbackMessages={enMessages}>{ui}</I18nProvider></QueryClientProvider>);
}

afterEach(() => cleanup());

describe("Auth v1 forms", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ["verify email", VerifyEmailForm],
    ["forgot password", ForgotPasswordForm],
  ])("uses the shared auth theme for %s", (_name, Form) => {
    render(<Form />);

    expect(document.querySelector(".auth-page")).toBeTruthy();
    expect(document.querySelector(".auth-card")).toBeTruthy();
  });

  it("preserves OTP form input and shows verification errors", async () => {
    vi.mocked(verifyEmailOtp).mockRejectedValue(new Error("Invalid or expired verification code"));
    render(<VerifyEmailForm />);

    fireEvent.change(screen.getByLabelText("Verification code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify email" }));

    expect(await screen.findByText("Invalid or expired verification code")).toBeTruthy();
    expect(screen.getByLabelText("Email")).toHaveProperty("value", "user@example.com");
    expect(screen.getByLabelText("Verification code")).toHaveProperty("value", "123456");
  });

  it("uses non-enumerating copy for forgot password requests", async () => {
    vi.mocked(requestPasswordResetOtp).mockResolvedValue();
    render(<ForgotPasswordForm />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "missing@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset code" }));

    expect(await screen.findByText("If that email has an account, a reset code has been sent.")).toBeTruthy();
    expect(requestPasswordResetOtp).toHaveBeenCalledWith("missing@example.com");
  });

  it("submits reset password OTP and redirects after success", async () => {
    vi.mocked(completePasswordReset).mockResolvedValue();
    render(<ResetPasswordForm />);

    fireEvent.change(screen.getByLabelText("Reset code"), { target: { value: "456789" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "new-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Save new password" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/en/login"));
    expect(completePasswordReset).toHaveBeenCalledWith({
      email: "user@example.com",
      otp: "456789",
      newPassword: "new-password",
    });
  });

  it("preserves change password values when current password validation fails", async () => {
    vi.mocked(changePassword).mockRejectedValue(new Error("Current password is invalid"));
    render(<ChangePasswordForm />);

    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "old-password" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "new-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));

    expect(await screen.findByText("Current password is invalid")).toBeTruthy();
    expect(screen.getByLabelText("Current password")).toHaveProperty("value", "old-password");
    expect(screen.getByLabelText("New password")).toHaveProperty("value", "new-password");
  });
});


describe("Auth form hydration", () => {
  it.each([
    { label: "verify email", Form: VerifyEmailForm, values: { "verify-email": "typed@example.com", "verify-otp": "123456" }, api: verifyEmailOtp, expected: { email: "typed@example.com", otp: "123456" } },
    { label: "forgot password", Form: ForgotPasswordForm, values: { "reset-request-email": "typed@example.com" }, api: requestPasswordResetOtp, expected: "typed@example.com" },
    { label: "reset password", Form: ResetPasswordForm, values: { "reset-email": "typed@example.com", "reset-otp": "123456", "reset-new-password": "new-password" }, api: completePasswordReset, expected: { email: "typed@example.com", otp: "123456", newPassword: "new-password" } },
    { label: "change password", Form: ChangePasswordForm, values: { "current-password": "old-password", "new-password": "new-password" }, api: changePassword, expected: { currentPassword: "old-password", newPassword: "new-password" } },
  ])("keeps $label inert before hydration and submits typed values afterward", async ({ Form, values, api, expected }) => {
    vi.clearAllMocks();
    // Keep submission pending so response handlers cannot clear the entered values.
    vi.mocked(api).mockImplementation(() => new Promise<void>(() => {}));
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const tree = <QueryClientProvider client={client}><I18nProvider locale="en" messages={enMessages} fallbackMessages={enMessages}><Form /></I18nProvider></QueryClientProvider>;
    const container = document.createElement("div");
    container.innerHTML = renderToString(tree);
    document.body.append(container);
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      const controls = Array.from(container.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button"));
      expect(controls.length).toBeGreaterThan(1);
      for (const control of controls) expect(control.disabled).toBe(true);
      await act(async () => { root = hydrateRoot(container, tree); });
      await waitFor(() => { for (const control of controls) expect(control.disabled).toBe(false); });
      for (const [id, value] of Object.entries(values)) {
        const input = container.querySelector<HTMLInputElement>(`#${id}`)!;
        fireEvent.change(input, { target: { value } });
        expect(input.value).toBe(value);
      }
      fireEvent.click(container.querySelector<HTMLButtonElement>('button[type="submit"]')!);
      await waitFor(() => expect(api).toHaveBeenCalledWith(expected));
    } finally {
      if (root) await act(async () => { root!.unmount(); });
      container.remove();
      client.clear();
    }
  });
});

vi.mock("#/i18n/navigation", () => ({ useLocalePath: () => (path: string) => `/en${path}` }))
