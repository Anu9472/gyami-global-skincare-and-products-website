import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { AuthProvider } from "./auth";

const respond = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
const ok = (data: unknown) => respond({ success: true, data, message: "ok" });
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <QueryClientProvider client={new QueryClient()}>
          <App />
        </QueryClientProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const signIn = () =>
  sessionStorage.setItem(
    "gyami.admin.session",
    JSON.stringify({ accessToken: "a", refreshToken: "r", user: { id: "1", email: "old@gyami.test", role: "ADMIN" } }),
  );

describe("administrator account", () => {
  const fetchMock = vi.fn<typeof fetch>();
  const sent = () => {
    const [url, init] = fetchMock.mock.calls.filter(([, options]) => options?.body).at(-1) ?? [];
    return [url, JSON.parse(init?.body as string)] as [string, unknown];
  };
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("requests a reset link from the sign-in page", async () => {
    fetchMock.mockImplementation(() => ok({ message: "Link sent." }));
    open("/login");
    fireEvent.click(screen.getByRole("link", { name: "Forgot password?" }));
    type("Email", "admin@gyami.test");
    click("Send reset link");
    expect(await screen.findByText("Link sent.")).toBeInTheDocument();
    expect(sent()).toEqual(["/api/v1/auth/admin/forgot-password", { email: "admin@gyami.test" }]);
  });

  it("sets a new password from the link and returns to sign in", async () => {
    fetchMock.mockImplementation(() => ok({ message: "done" }));
    open("/reset-password?token=abc");
    type("New password", "NewPassword1");
    type("Repeat new password", "Different1234");
    click("Save new password");
    expect(screen.getByRole("alert")).toHaveTextContent("do not match");
    expect(fetchMock).not.toHaveBeenCalled();
    type("Repeat new password", "NewPassword1");
    click("Save new password");
    expect(await screen.findByText("Password changed. Sign in with your new password.")).toBeInTheDocument();
    expect(sent()).toEqual(["/api/v1/auth/reset-password", { token: "abc", password: "NewPassword1" }]);
  });

  it("changes the email after the code is confirmed", async () => {
    signIn();
    fetchMock.mockImplementation((url) =>
      (url as string).endsWith("/confirm")
        ? ok({ message: "Email changed.", email: "new@gyami.test" })
        : ok({ message: "Code sent." }),
    );
    open("/account");
    type("New email", "new@gyami.test");
    fireEvent.change(screen.getAllByLabelText("Current password")[0]!, { target: { value: "OldPassword1" } });
    click("Send code");
    expect(await screen.findByText("Code sent.")).toBeInTheDocument();
    type("6-digit code", "654321");
    click("Confirm new email");
    expect(await screen.findByText("Signed in as new@gyami.test")).toBeInTheDocument();
    expect(sessionStorage.getItem("gyami.admin.session")).toContain("new@gyami.test");
  });

  it("shows a wrong current password without signing out, then signs out on success", async () => {
    signIn();
    fetchMock.mockImplementationOnce(() => respond({ success: false, message: "Current password is incorrect" }, 400));
    open("/account");
    fireEvent.change(screen.getAllByLabelText("Current password")[1]!, { target: { value: "wrong" } });
    type("New password", "NewPassword1");
    type("Repeat new password", "NewPassword1");
    click("Change password");
    expect(await screen.findByText("Current password is incorrect")).toBeInTheDocument();
    expect(sessionStorage.getItem("gyami.admin.session")).not.toBeNull();
    fetchMock.mockImplementation(() => ok({ message: "Password changed. Please sign in again." }));
    click("Change password");
    expect(await screen.findByText("Password changed. Please sign in again.")).toBeInTheDocument();
    expect(sessionStorage.getItem("gyami.admin.session")).toBeNull();
  });
});
