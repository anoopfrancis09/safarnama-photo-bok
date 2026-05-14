import type { Cart, CartAttribute, Product, ShopifyUserError } from '../types/shopify';

const SHOPIFY_DOMAIN = import.meta.env.VITE_SHOPIFY_STORE_DOMAIN;
const STOREFRONT_TOKEN = import.meta.env.VITE_SHOPIFY_STOREFRONT_PUBLIC_TOKEN;
const API_VERSION = import.meta.env.VITE_SHOPIFY_API_VERSION || '2026-04';

const PRODUCT_FIELDS = `
  id
  handle
  title
  description
  descriptionHtml
  availableForSale
  featuredImage {
    url
    altText
  }
  images(first: 10) {
    edges {
      node {
        url
        altText
      }
    }
  }
  variants(first: 100) {
    edges {
      node {
        id
        title
        availableForSale
        currentlyNotInStock
        quantityAvailable
        selectedOptions {
          name
          value
        }
        price {
          amount
          currencyCode
        }
      }
    }
  }
`;

const CART_FRAGMENT = `
  fragment CartFields on Cart {
    id
    checkoutUrl
    totalQuantity
    cost {
      subtotalAmount {
        amount
        currencyCode
      }
      totalAmount {
        amount
        currencyCode
      }
    }
    lines(first: 100) {
      edges {
        node {
          id
          quantity
          attributes {
            key
            value
          }
          merchandise {
            ... on ProductVariant {
              id
              title
              availableForSale
              currentlyNotInStock
              quantityAvailable
              selectedOptions {
                name
                value
              }
              price {
                amount
                currencyCode
              }
              product {
                id
                title
                handle
                featuredImage {
                  url
                  altText
                }
              }
            }
          }
          cost {
            amountPerQuantity {
              amount
              currencyCode
            }
            totalAmount {
              amount
              currencyCode
            }
          }
        }
      }
    }
  }
`;

type GraphQLEdge<T> = {
  node: T;
};

type ProductNode = Omit<Product, 'images' | 'variants'> & {
  images: { edges: Array<GraphQLEdge<Product['images'][number]>> };
  variants: { edges: Array<GraphQLEdge<Product['variants'][number]>> };
};

type CartResponse = Omit<Cart, 'lines'> & {
  lines: { edges: Array<GraphQLEdge<Cart['lines'][number]>> };
};

function edgesToArray<T>(connection?: { edges?: Array<GraphQLEdge<T>> } | null): T[] {
  return connection?.edges?.map((edge) => edge.node) ?? [];
}

function normalizeProduct(product: ProductNode): Product {
  return {
    ...product,
    images: edgesToArray(product.images),
    variants: edgesToArray(product.variants),
  };
}

function normalizeCart(cart?: CartResponse | null): Cart | null {
  if (!cart) return null;

  return {
    ...cart,
    lines: edgesToArray(cart.lines),
  };
}

export async function shopifyFetch<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  if (!SHOPIFY_DOMAIN || !STOREFRONT_TOKEN) {
    throw new Error('Missing Shopify environment variables. Check your .env file.');
  }

  const response = await fetch(`https://${SHOPIFY_DOMAIN}/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': STOREFRONT_TOKEN,
    },
    body: JSON.stringify({ query, variables }),
  });

  const json = await response.json();

  if (!response.ok || json.errors) {
    console.error('Shopify API error:', json);
    throw new Error(json.errors?.[0]?.message || 'Shopify API request failed');
  }

  return json.data as T;
}

function throwIfUserErrors(errors?: ShopifyUserError[]) {
  if (errors?.length) {
    throw new Error(errors.map((error) => error.message).join(', '));
  }
}

export async function getProducts(): Promise<Product[]> {
  const query = `
    query Products {
      products(first: 50, sortKey: TITLE) {
        edges {
          node {
            ${PRODUCT_FIELDS}
          }
        }
      }
    }
  `;

  const data = await shopifyFetch<{ products: { edges: Array<GraphQLEdge<ProductNode>> } }>(query);
  return edgesToArray(data.products).map(normalizeProduct);
}

export async function getProductByHandle(handle: string): Promise<Product | null> {
  const query = `
    query ProductByHandle($handle: String!) {
      product(handle: $handle) {
        ${PRODUCT_FIELDS}
      }
    }
  `;

  const data = await shopifyFetch<{ product: ProductNode | null }>(query, { handle });
  return data.product ? normalizeProduct(data.product) : null;
}

export async function getCart(cartId: string): Promise<Cart | null> {
  const query = `
    ${CART_FRAGMENT}
    query GetCart($cartId: ID!) {
      cart(id: $cartId) {
        ...CartFields
      }
    }
  `;

  const data = await shopifyFetch<{ cart: CartResponse | null }>(query, { cartId });
  return normalizeCart(data.cart);
}

export async function createCart(
  variantId: string,
  quantity: number,
  attributes: CartAttribute[] = []
): Promise<Cart> {
  const mutation = `
    ${CART_FRAGMENT}
    mutation CreateCart($input: CartInput!) {
      cartCreate(input: $input) {
        cart {
          ...CartFields
        }
        userErrors {
          field
          message
        }
      }
    }
  `;

  const data = await shopifyFetch<{
    cartCreate: {
      cart: CartResponse | null;
      userErrors: ShopifyUserError[];
    };
  }>(mutation, {
    input: {
      lines: [
        {
          merchandiseId: variantId,
          quantity,
          attributes,
        },
      ],
    },
  });

  throwIfUserErrors(data.cartCreate.userErrors);

  const cart = normalizeCart(data.cartCreate.cart);
  if (!cart) throw new Error('Unable to create cart.');
  return cart;
}

export async function addCartLine(
  cartId: string,
  variantId: string,
  quantity: number,
  attributes: CartAttribute[] = []
): Promise<Cart> {
  const mutation = `
    ${CART_FRAGMENT}
    mutation AddCartLine($cartId: ID!, $lines: [CartLineInput!]!) {
      cartLinesAdd(cartId: $cartId, lines: $lines) {
        cart {
          ...CartFields
        }
        userErrors {
          field
          message
        }
      }
    }
  `;

  const data = await shopifyFetch<{
    cartLinesAdd: {
      cart: CartResponse | null;
      userErrors: ShopifyUserError[];
    };
  }>(mutation, {
    cartId,
    lines: [
      {
        merchandiseId: variantId,
        quantity,
        attributes,
      },
    ],
  });

  throwIfUserErrors(data.cartLinesAdd.userErrors);

  const cart = normalizeCart(data.cartLinesAdd.cart);
  if (!cart) throw new Error('Unable to add item to cart.');
  return cart;
}

export async function updateCartLine(cartId: string, lineId: string, quantity: number): Promise<Cart> {
  const mutation = `
    ${CART_FRAGMENT}
    mutation UpdateCartLine($cartId: ID!, $lines: [CartLineUpdateInput!]!) {
      cartLinesUpdate(cartId: $cartId, lines: $lines) {
        cart {
          ...CartFields
        }
        userErrors {
          field
          message
        }
      }
    }
  `;

  const data = await shopifyFetch<{
    cartLinesUpdate: {
      cart: CartResponse | null;
      userErrors: ShopifyUserError[];
    };
  }>(mutation, {
    cartId,
    lines: [
      {
        id: lineId,
        quantity,
      },
    ],
  });

  throwIfUserErrors(data.cartLinesUpdate.userErrors);

  const cart = normalizeCart(data.cartLinesUpdate.cart);
  if (!cart) throw new Error('Unable to update cart item.');
  return cart;
}

export async function removeCartLine(cartId: string, lineId: string): Promise<Cart> {
  const mutation = `
    ${CART_FRAGMENT}
    mutation RemoveCartLine($cartId: ID!, $lineIds: [ID!]!) {
      cartLinesRemove(cartId: $cartId, lineIds: $lineIds) {
        cart {
          ...CartFields
        }
        userErrors {
          field
          message
        }
      }
    }
  `;

  const data = await shopifyFetch<{
    cartLinesRemove: {
      cart: CartResponse | null;
      userErrors: ShopifyUserError[];
    };
  }>(mutation, {
    cartId,
    lineIds: [lineId],
  });

  throwIfUserErrors(data.cartLinesRemove.userErrors);

  const cart = normalizeCart(data.cartLinesRemove.cart);
  if (!cart) throw new Error('Unable to remove cart item.');
  return cart;
}
