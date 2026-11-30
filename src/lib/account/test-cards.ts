/**
 * The fake payment provider's test cards (storefront-api app/payments/fake.py), for the "Add
 * test card" button in demo mode. Outcomes are decided by the card id.
 */
export const TEST_CARDS = [
  { id: "pm_card_visa", label: "Visa •••• 4242", hint: "Payments succeed" },
  { id: "pm_card_declined", label: "Visa •••• 0002", hint: "Payments are declined" },
  { id: "pm_card_authentication_required", label: "Visa •••• 3155", hint: "Payments need 3-D Secure" },
] as const;

export type TestCardId = (typeof TEST_CARDS)[number]["id"];

/**
 * The provider payment method id to save. Card ids are unique across accounts, so a shared
 * "pm_card_visa" would be refused as another account's card the second time anyone uses the
 * demo; the API's own dev endpoints use "pm_card_visa_u<user id>" for the same reason, and the
 * fake provider charges any unknown id like a working Visa.
 *
 * The declined and 3-D Secure cards only behave that way under their exact ids (the fake
 * provider compares with ==), so a suffixed copy would quietly act like a working Visa. They
 * keep their exact ids until the API matches them by prefix; meanwhile only one account per
 * API process can hold each, and the dialog explains the 409 (see `isSharedTestCard`).
 */
export function testCardProviderId(card: TestCardId, userId: number): string {
  if (card === "pm_card_visa") return `pm_card_visa_u${userId}`;
  return card;
}

/** Test cards saved under a fixed id, which only one demo account can hold at a time. */
export function isSharedTestCard(card: TestCardId): boolean {
  return card !== "pm_card_visa";
}

/** Demo copy for payment_method_taken on a shared test card. */
export const SHARED_TEST_CARD_TAKEN =
  "Another demo account already holds this test card, and the demo can give it to only one account at a time. Pick “Payments succeed” instead, or try this card on a freshly started demo.";
