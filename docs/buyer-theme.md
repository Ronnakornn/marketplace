# Buyer Marketplace Theme

This document defines the buyer-facing UI theme used by `MarketplaceHome` and all buyer routes.

## Scope

Applies to:

- `/`
- `/search`
- `/categories/*`
- `/products/*`
- `/cart`
- `/checkout`
- `/orders/*`
- `/profile`
- `/notifications`

Shared controls use the neutral foundation in `app/styles.css`. Seller keeps its light orange workspace. Admin keeps its separate blue light/dark tokens and portal styles. Business permissions and API contracts are independent of presentation.

## Visual Direction

The buyer experience should feel like a fast mobile-first commerce marketplace:

- bright white surfaces on a soft `#f7f8fb` page background
- orange commerce accents for primary actions, deals, active navigation, and price emphasis
- slate text for readability
- compact product cards designed for scanning and repeated shopping actions
- sticky mobile navigation and sticky purchase actions where useful

## Color Tokens

Use Tailwind utility colors consistently:

- Page background: `bg-[#f7f8fb]`
- Primary action: `bg-primary text-primary-foreground, with #c2410c / white in the light foundation`
- Price/action accent: `text-orange-700`
- Soft accent surfaces: `bg-orange-50 border-orange-100`
- Positive state: `emerald-*`
- Error state: `red-*`
- Body text: `text-slate-950`, `text-slate-700`, `text-slate-500`
- Card border: `border-slate-200`

Avoid buyer pages dominated by purple, beige, dark slate, or decorative gradients. Gradients are allowed only for product image placeholders or high-impact promotional panels.

## Shape And Layout

- Page max width: `max-w-6xl` for product/search surfaces, `max-w-5xl` for checkout/cart/order flows.
- Page padding: `px-3` on mobile, with bottom padding when sticky bars are present.
- Cards: use `rounded-2xl border border-slate-200 bg-white shadow-sm`.
- Small controls/badges: use `rounded-full` or `rounded-2xl`.
- Avoid nested cards. Use sections and repeated cards only.
- Product grids: `grid-cols-2` mobile, then `sm:grid-cols-3`, `lg:grid-cols-4` where space allows.

## Navigation

Buyer and guest home share the five destinations in `app/components/buyer-navigation.ts`:

- Home: `/`
- Search: `/search`
- Deals: `/deals`
- Orders: `/orders`
- Account: `/profile`

Cart remains available in the header, including signed-out browsing. The primary destinations render as a desktop navigation row and a mobile bottom bar. Active links expose `aria-current="page"`.

`MarketplaceSearch` keeps a native GET form, a persistent accessible name and an explicit submit action. Search occupies its own row below the utility controls on narrow screens. Guest home remains server-rendered; session-dependent header controls keep their hydration guard.

The bottom navigation stays hidden on cart, checkout, payment return, review and return-submission routes that provide fixed actions. Keep bottom content clearance when adding a fixed control.

## Readability and interaction

- Keep the bundled Noto Sans Thai font for both languages.
- Category labels wrap and narrow screens show three or four columns, rather than truncating ten-column labels.
- Desktop catalog filters clear the full buyer header and scroll within the remaining viewport height.
- Product prices occupy their own row and may wrap. Do not truncate or convert exact monetary strings.
- Shared default controls are 44px high. Compact variants remain available for dense desktop tables.
- Keyboard focus is visible across shared controls. Reduced-motion preferences apply across every workspace.
- Loading states have a status name. Errors are announced, while retries retain their existing API behavior.
- Account shortcuts precede editing; sign-out follows the account sections.
- Authentication fields support autocomplete, password visibility and localized navigation links.
- Mobile workspace drawers have a visible translated close button. Admin provides a skip link, language switcher and current-page semantics.

## Commerce Actions

- Product cards link to `/products/{productId}`.
- Add-to-cart actions call buyer cart APIs and invalidate `buyer-cart`.
- Checkout actions use sticky bottom bars on mobile.
- Private buyer data must remain route-scoped and must not be cached globally.

## Copy

Use concise commerce copy through translation keys in both `messages/en.json` and `messages/th.json`. Save files as UTF-8.
