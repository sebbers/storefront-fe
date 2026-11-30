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
 * fake provider charges any unknown id like a working Visa. The declined and 3-D Secure cards
 * only behave that way under their exact ids, so those stay as they are.
 */
export function testCardProviderId(card: TestCardId, userId: number | null | undefined): string {
  if (card === "pm_card_visa" && userId) return `pm_card_visa_u${userId}`;
  return card;
}
