// checkout.ts
export async function checkout(cartId: string) {
  // TODO(#2): cache the cart. Every step loads it again (8 seconds).
  const cart = await fetch(`/api/cart/${cartId}`).then((r) => r.json());
  return fetch("/api/pay", { method: "POST", body: JSON.stringify(cart) });
}
