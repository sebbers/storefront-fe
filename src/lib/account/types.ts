import type { Schema } from "@/lib/api";

/** Contract types (storefront-contracts v0.3.0) the account pages share. */
export type PublicConfig = Schema<"PublicConfigOut">;
/** An off-session charge waiting for the customer to authenticate (3-D Secure). */
export type PaymentAction = Schema<"PaymentActionOut">;
/** payment_action is set when this period's renewal charge needs the customer to authenticate. */
export type AccountSubscription = Schema<"SubscriptionOut">;
export type AccountInvoice = Schema<"AccountInvoiceOut">;
export type AccountInvoicePage = Schema<"Page_AccountInvoiceOut_">;
export type PayInvoiceResult = Schema<"PayInvoiceOut">;
