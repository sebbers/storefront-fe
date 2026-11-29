import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CopyableCode, CopyButton } from "./copy-button";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

describe("CopyButton", () => {
  afterEach(() => vi.useRealTimers());

  it("copies the value, confirms, then resets", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    render(<CopyButton value="ABCD-1234-EFGH" label="Copy license key" />);
    const button = screen.getByRole("button", { name: "Copy license key" });
    await user.click(button);
    expect(writeText).toHaveBeenCalledWith("ABCD-1234-EFGH");
    expect(button).toHaveAttribute("data-copied", "true");
    expect(screen.getByText("Copied to clipboard")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(2100));
    expect(button).not.toHaveAttribute("data-copied");
  });

  it("explains when the clipboard is unavailable", async () => {
    const { toast } = await import("sonner");
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    render(<CopyButton value="X" />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Copy" }));
    expect(toast.error).toHaveBeenCalled();
  });

  it("renders a code with its copy button", () => {
    render(<CopyableCode value="KEY-1" label="Copy key" />);
    expect(screen.getByText("KEY-1").tagName).toBe("CODE");
    expect(screen.getByRole("button", { name: "Copy key" })).toBeInTheDocument();
  });
});
