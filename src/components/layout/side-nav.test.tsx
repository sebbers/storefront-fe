import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { isActive, SideNav } from "./side-nav";

vi.mock("next/navigation", () => ({ usePathname: () => "/account/orders/SF-1001" }));

describe("isActive", () => {
  it("matches a section and its children", () => {
    expect(isActive({ href: "/account/orders", label: "Orders" }, "/account/orders")).toBe(true);
    expect(isActive({ href: "/account/orders", label: "Orders" }, "/account/orders/SF-1")).toBe(true);
    expect(isActive({ href: "/account/orders", label: "Orders" }, "/account/ordersx")).toBe(false);
  });

  it("matches index items exactly", () => {
    expect(isActive({ href: "/account", label: "Overview", exact: true }, "/account")).toBe(true);
    expect(isActive({ href: "/account", label: "Overview", exact: true }, "/account/orders")).toBe(false);
    expect(isActive({ href: "/account", label: "Overview" }, null)).toBe(false);
  });
});

describe("SideNav", () => {
  it("marks the current section with aria-current", async () => {
    render(
      <SideNav
        label="Account"
        items={[
          { href: "/account", label: "Overview", exact: true },
          { href: "/account/orders", label: "Orders" },
        ]}
      />,
    );
    expect(screen.getByRole("navigation", { name: "Account" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Orders" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Overview" })).not.toHaveAttribute("aria-current");
  });
});
