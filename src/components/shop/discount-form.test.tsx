import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { queryKeys } from "@/lib/query-keys";
import { DISCOUNT_ERROR_MESSAGES } from "@/lib/shop/discount-errors";
import { cart } from "@/lib/shop/test-fixtures";

import { jsonResponse, renderWithQuery } from "../../../test/utils";

import { DiscountForm } from "./discount-form";

function stubDiscount(response: Response) {
  const fetchMock = vi.fn(async (_request: Request) => response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("<DiscountForm />", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["discount_expired", "That discount code has expired"],
    ["discount_minimum_not_met", "Your cart doesn't reach the minimum for that discount code"],
    ["discount_not_found", "That discount code doesn't exist"],
  ])("shows %s in plain words next to the code field", async (code, apiMessage) => {
    stubDiscount(jsonResponse({ error: { code, message: apiMessage, field: "code" } }, 400));
    renderWithQuery(<DiscountForm cart={cart()} />);

    const input = screen.getByLabelText("Discount code");
    await userEvent.type(input, "SPRING");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(await screen.findByText(DISCOUNT_ERROR_MESSAGES[code])).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input.getAttribute("aria-describedby")).toBeTruthy();
    expect(document.getElementById(input.getAttribute("aria-describedby")!)).toHaveTextContent(DISCOUNT_ERROR_MESSAGES[code]);
  });

  it("puts a non-discount failure at the form level", async () => {
    stubDiscount(jsonResponse({ error: { code: "rate_limited", message: "Too many attempts. Wait a minute" } }, 429));
    renderWithQuery(<DiscountForm cart={cart()} />);
    await userEvent.type(screen.getByLabelText("Discount code"), "X");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByText("Too many attempts. Wait a minute")).toBeInTheDocument();
    expect(screen.getByLabelText("Discount code")).not.toHaveAttribute("aria-invalid");
  });

  it("applies a code and writes the recalculated cart into the shared query", async () => {
    const applied = cart({ discount_code: "WELCOME10", discount_cents: 290, total_cents: 2610 });
    const fetchMock = stubDiscount(jsonResponse(applied));
    const { client } = renderWithQuery(<DiscountForm cart={cart()} />);
    const setQueryData = vi.spyOn(client, "setQueryData");
    await userEvent.type(screen.getByLabelText("Discount code"), "WELCOME10");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    await vi.waitFor(() => expect(setQueryData).toHaveBeenCalledWith(queryKeys.cart, applied));
    const request = fetchMock.mock.calls[0][0];
    expect(new URL(request.url).pathname).toBe("/api/v1/cart/discount");
    expect(await request.json()).toEqual({ code: "WELCOME10" });
  });

  it("validates before calling the API", async () => {
    const fetchMock = stubDiscount(jsonResponse({}));
    renderWithQuery(<DiscountForm cart={cart()} />);
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByText("Enter a discount code")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explains a stored code that no longer applies, with a way to remove it", () => {
    renderWithQuery(
      <DiscountForm
        cart={cart({ discount_code: "SUMMER", discount_error: { code: "discount_minimum_not_met", message: "API text" } })}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(DISCOUNT_ERROR_MESSAGES.discount_minimum_not_met);
    expect(screen.getByRole("button", { name: "Remove discount code SUMMER" })).toBeInTheDocument();
  });
});
