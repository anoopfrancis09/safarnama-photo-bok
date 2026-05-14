export type AlbumImage = {
  id: string;
  name: string;
  src: string;
};

export type AlbumPageDesign = {
  id: string;
  title: string;
  json: unknown | null;
  previewSrc: string;
  updatedAt?: string;
};

export type AlbumDesign = {
  designId: string;
  productId: string;
  productTitle: string;
  productHandle: string;
  variantId: string;
  variantTitle: string;
  quantity: number;
  coverTitle: string;
  coverSubtitle: string;
  coverStyle: string;
  coverImageId: string;
  images: AlbumImage[];
  pageDesigns: AlbumPageDesign[];
  createdAt: string;
};
