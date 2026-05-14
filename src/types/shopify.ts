export type Money = {
  amount: string;
  currencyCode: string;
};

export type SelectedOption = {
  name: string;
  value: string;
};

export type ProductImage = {
  url: string;
  altText: string | null;
};

export type ProductVariant = {
  id: string;
  title: string;
  availableForSale: boolean;
  currentlyNotInStock: boolean;
  quantityAvailable: number | null;
  selectedOptions: SelectedOption[];
  price: Money;
};

export type Product = {
  id: string;
  handle: string;
  title: string;
  description: string;
  descriptionHtml: string;
  availableForSale: boolean;
  featuredImage: ProductImage | null;
  images: ProductImage[];
  variants: ProductVariant[];
};

export type CartAttribute = {
  key: string;
  value: string;
};

export type CartLine = {
  id: string;
  quantity: number;
  attributes: CartAttribute[];
  merchandise: ProductVariant & {
    product: {
      id: string;
      title: string;
      handle: string;
      featuredImage: ProductImage | null;
    };
  };
  cost: {
    amountPerQuantity: Money;
    totalAmount: Money;
  };
};

export type Cart = {
  id: string;
  checkoutUrl: string;
  totalQuantity: number;
  cost: {
    subtotalAmount: Money;
    totalAmount: Money;
  };
  lines: CartLine[];
};

export type ShopifyUserError = {
  field?: string[] | null;
  message: string;
};
