/** Store pages: home, categories, products, cart, checkout. Content width with page gutters. */
export default function ShopLayout({ children }: LayoutProps<"/">) {
  return <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:py-12">{children}</div>;
}
