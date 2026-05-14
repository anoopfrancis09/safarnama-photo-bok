import { forwardRef, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import HTMLFlipBook from 'react-pageflip';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FabricPageEditor } from '../components/FabricPageEditor';
import { useCart } from '../context/CartContext';
import { formatMoney } from '../lib/format';
import { saveAlbumDesign } from '../lib/designStorage';
import { downloadAlbumDesignPdf } from '../lib/pdfExport';
import { getProductByHandle } from '../lib/shopify';
import type { AlbumDesign, AlbumImage, AlbumPageDesign } from '../types/album';
import type { CartAttribute, Product, ProductVariant } from '../types/shopify';

const STEPS = ['Album', 'Images', 'Cover', 'Pages', 'Preview'];

type FlipPage = {
  id: string;
  pageNumber: number;
  title: string;
  previewSrc?: string;
};

type PageFlipRef = {
  pageFlip: () => {
    flipNext: () => void;
    flipPrev: () => void;
    flip: (page: number) => void;
    turnToPage: (page: number) => void;
  } | undefined;
};

type FlipCoverPageProps = {
  type: 'front' | 'back';
  coverStyle: string;
  coverTitle: string;
  coverSubtitle: string;
  coverImage?: AlbumImage;
  productTitle: string;
  albumOption: string;
};

type FlipAlbumPageProps = {
  page: FlipPage;
};

type ImageAddRequest = {
  requestId: string;
  imageId: string;
} | null;

const FlipCoverPage = forwardRef<HTMLDivElement, FlipCoverPageProps>(
  ({ type, coverStyle, coverTitle, coverSubtitle, coverImage, productTitle, albumOption }, ref) => (
    <div ref={ref} className={`book-page book-cover-page visual-hard-cover ${type}`} data-density="soft">
      <div className={`book-page-content cover-style-${coverStyle.toLowerCase()}`}>
        {type === 'front' && coverImage ? <img src={coverImage.src} alt="Album cover" /> : null}
        <div className="book-cover-overlay">
          {type === 'front' ? (
            <>
              <p>{coverStyle}</p>
              <h3>{coverTitle || productTitle}</h3>
              {coverSubtitle ? <span>{coverSubtitle}</span> : null}
            </>
          ) : (
            <>
              <p>Safarnama Books</p>
              <h3>{productTitle}</h3>
              <span>{albumOption || 'Custom photo album'}</span>
            </>
          )}
        </div>
      </div>
    </div>
  )
);

const FlipAlbumPage = forwardRef<HTMLDivElement, FlipAlbumPageProps>(({ page }, ref) => (
  <div ref={ref} className="book-page inner-page designed-leaf">
    <div className="book-page-content album-leaf-content designed-leaf-content">
      {page.previewSrc ? (
        <img src={page.previewSrc} alt={page.title} className="designed-page-preview" />
      ) : (
        <div className="empty-designed-page">
          <strong>{page.title}</strong>
          <span>No design saved yet</span>
        </div>
      )}
      <footer>{page.pageNumber}</footer>
    </div>
  </div>
));

function getVariantLabel(variant: ProductVariant) {
  if (variant.selectedOptions.length) {
    return variant.selectedOptions.map((option) => `${option.name}: ${option.value}`).join(' / ');
  }

  return variant.title;
}

function findOptionValue(variant: ProductVariant | undefined, optionNames: string[]) {
  if (!variant) return '';
  const loweredNames = optionNames.map((name) => name.toLowerCase());
  return (
    variant.selectedOptions.find((option) => loweredNames.some((name) => option.name.toLowerCase().includes(name)))
      ?.value ?? ''
  );
}

function createEmptyPage(index: number): AlbumPageDesign {
  return {
    id: crypto.randomUUID(),
    title: `Page ${index + 1}`,
    json: null,
    previewSrc: '',
  };
}

function readFileAsDataUrl(file: File): Promise<AlbumImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      resolve({
        id: crypto.randomUUID(),
        name: file.name,
        src: String(reader.result),
      });
    };

    reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function getImage(images: AlbumImage[], imageId: string) {
  return images.find((image) => image.id === imageId);
}

function preloadImage(src: string) {
  return new Promise<void>((resolve) => {
    const image = new Image();
    image.onload = async () => {
      try {
        if ('decode' in image) {
          await image.decode();
        }
      } catch {
        // Some browsers reject decode for data URLs even after load. The image is still cached at this point.
      } finally {
        resolve();
      }
    };
    image.onerror = () => resolve();
    image.src = src;
  });
}

export function AlbumBuilderPage() {
  const { handle = '' } = useParams();
  const navigate = useNavigate();
  const { addToCart, isCartLoading } = useCart();
  const pageFlipRef = useRef<PageFlipRef | null>(null);

  const [product, setProduct] = useState<Product | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [images, setImages] = useState<AlbumImage[]>([]);
  const [coverTitle, setCoverTitle] = useState('');
  const [coverSubtitle, setCoverSubtitle] = useState('');
  const [coverStyle, setCoverStyle] = useState('Classic');
  const [coverImageId, setCoverImageId] = useState('');
  const [pageDesigns, setPageDesigns] = useState<AlbumPageDesign[]>([
    createEmptyPage(0),
    createEmptyPage(1),
    createEmptyPage(2),
    createEmptyPage(3),
  ]);
  const [selectedPageId, setSelectedPageId] = useState('');
  const [imageAddRequest, setImageAddRequest] = useState<ImageAddRequest>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isPreparingPreview, setIsPreparingPreview] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [currentBookPage, setCurrentBookPage] = useState(0);

  useEffect(() => {
    async function loadProduct() {
      try {
        setIsLoading(true);
        setError(null);
        const nextProduct = await getProductByHandle(handle);

        if (!nextProduct) {
          setError('Product not found. Check the product handle and Headless sales channel availability.');
          return;
        }

        setProduct(nextProduct);
        const firstAvailableVariant = nextProduct.variants.find((variant) => variant.availableForSale) ?? nextProduct.variants[0];
        setSelectedVariantId(firstAvailableVariant?.id ?? '');
        setCoverTitle(nextProduct.title);
      } catch (error) {
        console.error(error);
        setError(error instanceof Error ? error.message : 'Unable to load album product.');
      } finally {
        setIsLoading(false);
      }
    }

    void loadProduct();
  }, [handle]);

  useEffect(() => {
    setSelectedPageId((currentPageId) => currentPageId || pageDesigns[0]?.id || '');
  }, [pageDesigns]);

  useEffect(() => {
    if (!isPreviewOpen) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsPreviewOpen(false);
      }
    }

    document.body.classList.add('modal-open');
    window.addEventListener('keydown', closeOnEscape);

    return () => {
      document.body.classList.remove('modal-open');
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [isPreviewOpen]);

  const selectedVariant = useMemo(
    () => product?.variants.find((variant) => variant.id === selectedVariantId),
    [product?.variants, selectedVariantId]
  );

  const selectedSize = findOptionValue(selectedVariant, ['size']);
  const selectedPageCount = findOptionValue(selectedVariant, ['page', 'pages']);
  const selectedCover = findOptionValue(selectedVariant, ['cover', 'type']);
  const coverImage = getImage(images, coverImageId) ?? images[0];
  const albumOption = selectedVariant ? getVariantLabel(selectedVariant) : '';
  const selectedPage = pageDesigns.find((page) => page.id === selectedPageId) ?? pageDesigns[0];

  const bookPages = useMemo<FlipPage[]>(
    () =>
      pageDesigns.map((page, index) => ({
        id: page.id,
        pageNumber: index + 1,
        title: page.title || `Page ${index + 1}`,
        previewSrc: page.previewSrc,
      })),
    [pageDesigns]
  );

  const totalFlipbookLeaves = bookPages.length + 2;

  const previewImageSources = useMemo(
    () =>
      Array.from(
        new Set(
          [coverImage?.src, ...bookPages.map((page) => page.previewSrc)].filter((src): src is string => Boolean(src))
        )
      ),
    [bookPages, coverImage?.src]
  );

  const canContinue = useMemo(() => {
    if (step === 0) return Boolean(selectedVariant?.availableForSale);
    if (step === 1) return images.length > 0;
    if (step === 2) return Boolean(coverTitle.trim() && coverImage);
    if (step === 3) return pageDesigns.length > 0;
    return true;
  }, [coverImage, coverTitle, images.length, pageDesigns.length, selectedVariant?.availableForSale, step]);

  async function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;

    try {
      setIsUploading(true);
      setMessage(null);
      const nextImages = await Promise.all(files.map(readFileAsDataUrl));
      setImages((currentImages) => {
        const updatedImages = [...currentImages, ...nextImages];
        if (!coverImageId && updatedImages[0]) {
          setCoverImageId(updatedImages[0].id);
        }
        return updatedImages;
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to upload images.');
    } finally {
      setIsUploading(false);
      event.target.value = '';
    }
  }

  function removeImage(imageId: string) {
    setImages((currentImages) => currentImages.filter((image) => image.id !== imageId));

    if (coverImageId === imageId) {
      setCoverImageId('');
    }
  }

  function updatePageDesign(pageId: string, updates: Partial<AlbumPageDesign>) {
    setPageDesigns((currentPages) =>
      currentPages.map((page) => (page.id === pageId ? { ...page, ...updates } : page))
    );
  }

  function addPage() {
    setPageDesigns((currentPages) => {
      const nextPage = createEmptyPage(currentPages.length);
      setSelectedPageId(nextPage.id);
      return [...currentPages, nextPage];
    });
  }

  function removePage(pageId: string) {
    setPageDesigns((currentPages) => {
      if (currentPages.length <= 1) return currentPages;
      const nextPages = currentPages.filter((page) => page.id !== pageId);
      if (selectedPageId === pageId) {
        setSelectedPageId(nextPages[0]?.id ?? '');
      }
      return nextPages.map((page, index) => ({ ...page, title: page.title || `Page ${index + 1}` }));
    });
  }

  function addImageToSelectedPage(imageId: string) {
    setImageAddRequest({
      imageId,
      requestId: crypto.randomUUID(),
    });
  }

  function handleImageAddHandled(requestId: string) {
    setImageAddRequest((currentRequest) => (currentRequest?.requestId === requestId ? null : currentRequest));
  }

  function goNext() {
    if (!canContinue) {
      setMessage('Please complete this step before continuing.');
      return;
    }
    setMessage(null);
    setStep((currentStep) => Math.min(currentStep + 1, STEPS.length - 1));
  }

  function goBack() {
    setMessage(null);
    setStep((currentStep) => Math.max(currentStep - 1, 0));
  }

  async function openPreview() {
    setIsPreparingPreview(true);
    setMessage(null);

    try {
      await Promise.all(previewImageSources.map(preloadImage));
      setCurrentBookPage(0);
      setIsPreviewOpen(true);
    } finally {
      setIsPreparingPreview(false);
    }
  }

  function flipNext() {
    pageFlipRef.current?.pageFlip()?.flipNext();
  }

  function flipPrev() {
    pageFlipRef.current?.pageFlip()?.flipPrev();
  }

  function flipToPage(pageNumber: number) {
    pageFlipRef.current?.pageFlip()?.flip(pageNumber);
  }

  async function handleDownloadPdf() {
    if (!product) return;

    try {
      setIsGeneratingPdf(true);
      setMessage(null);
      await downloadAlbumDesignPdf({
        productTitle: product.title,
        albumOption,
        coverTitle,
        coverSubtitle,
        coverStyle,
        coverImage,
        pageDesigns,
      });
    } catch (error) {
      console.error(error);
      setMessage(error instanceof Error ? error.message : 'Unable to generate the PDF preview.');
    } finally {
      setIsGeneratingPdf(false);
    }
  }

  async function handleAddToCart() {
    if (!product || !selectedVariant) return;

    try {
      setMessage(null);
      const designId = `album_${Date.now()}`;
      const design: AlbumDesign = {
        designId,
        productId: product.id,
        productTitle: product.title,
        productHandle: product.handle,
        variantId: selectedVariant.id,
        variantTitle: getVariantLabel(selectedVariant),
        quantity,
        coverTitle,
        coverSubtitle,
        coverStyle,
        coverImageId: coverImage?.id ?? '',
        images,
        pageDesigns,
        createdAt: new Date().toISOString(),
      };

      await saveAlbumDesign(design);

      const cartAttributes: CartAttribute[] = [
        { key: 'designId', value: designId },
        { key: 'coverTitle', value: coverTitle },
        { key: 'albumOption', value: getVariantLabel(selectedVariant) },
        { key: 'uploadedImages', value: String(images.length) },
        { key: 'pagesDesigned', value: String(pageDesigns.length) },
      ];

      await addToCart(selectedVariant.id, quantity, cartAttributes);
      navigate('/cart');
    } catch (error) {
      console.error(error);
      setMessage(error instanceof Error ? error.message : 'Unable to add album to cart.');
    }
  }

  if (isLoading) {
    return (
      <main>
        <p className="state-card">Loading album product...</p>
      </main>
    );
  }

  if (error || !product) {
    return (
      <main>
        <div className="state-card large error-block">
          <h1>Unable to open album builder</h1>
          <p>{error}</p>
          <Link to="/" className="primary-link">
            Back to products
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main>
      <section className="builder-hero">
        <div>
          <p className="eyebrow">Album builder</p>
          <h1>{product.title}</h1>
          <p>{product.description || 'Choose your album, upload images, design the cover and preview before checkout.'}</p>
        </div>
        <div className="builder-hero-image">
          {product.featuredImage ? <img src={product.featuredImage.url} alt={product.featuredImage.altText || product.title} /> : null}
        </div>
      </section>

      <nav className="stepper" aria-label="Album design steps">
        {STEPS.map((label, index) => (
          <button
            key={label}
            type="button"
            className={index === step ? 'active' : index < step ? 'done' : ''}
            onClick={() => setStep(index)}
          >
            <span>{index + 1}</span>
            {label}
          </button>
        ))}
      </nav>

      {message ? <p className="state-card compact">{message}</p> : null}

      <section className="builder-card">
        {step === 0 ? (
          <div className="builder-grid two-col">
            <div>
              <h2>Choose album type, size and page count</h2>
              <p className="muted-text">
                These options come from your Shopify product variants. Add sizes/page counts/cover types in Shopify and
                they will appear here.
              </p>

              <label className="field">
                <span>Album option</span>
                <select value={selectedVariantId} onChange={(event) => setSelectedVariantId(event.target.value)}>
                  {product.variants.map((variant) => (
                    <option key={variant.id} value={variant.id} disabled={!variant.availableForSale}>
                      {getVariantLabel(variant)} - {formatMoney(variant.price)}{' '}
                      {!variant.availableForSale ? '(Out of stock)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field short-field">
                <span>Quantity / copies</span>
                <input
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(event) => setQuantity(Math.max(1, Number(event.target.value) || 1))}
                />
              </label>
            </div>

            <div className="option-summary">
              <h3>Selected album</h3>
              <dl>
                <div>
                  <dt>Variant</dt>
                  <dd>{selectedVariant ? getVariantLabel(selectedVariant) : 'Not selected'}</dd>
                </div>
                <div>
                  <dt>Size</dt>
                  <dd>{selectedSize || 'From Shopify variant'}</dd>
                </div>
                <div>
                  <dt>Pages</dt>
                  <dd>{selectedPageCount || 'From Shopify variant'}</dd>
                </div>
                <div>
                  <dt>Cover</dt>
                  <dd>{selectedCover || 'From Shopify variant'}</dd>
                </div>
                <div>
                  <dt>Price</dt>
                  <dd>{selectedVariant ? formatMoney(selectedVariant.price) : '-'}</dd>
                </div>
              </dl>
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div>
            <h2>Upload or select images</h2>
            <p className="muted-text">
              This MVP keeps uploaded images in memory while editing and saves the final design in IndexedDB before checkout.
              For production, upload originals to Vercel Blob, S3/R2 or Cloudinary and store only URLs against the design ID.
            </p>

            <label className="upload-dropzone">
              <input type="file" accept="image/*" multiple onChange={handleImageUpload} />
              <strong>{isUploading ? 'Reading images...' : 'Choose images'}</strong>
              <span>Upload JPG, PNG or WebP files for the album.</span>
            </label>

            <div className="image-grid">
              {images.map((image) => (
                <figure key={image.id} className="image-tile">
                  <img src={image.src} alt={image.name} />
                  <figcaption>{image.name}</figcaption>
                  <button type="button" className="text-button" onClick={() => removeImage(image.id)}>
                    Remove
                  </button>
                </figure>
              ))}
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="builder-grid two-col">
            <div>
              <h2>Cover editor</h2>
              <label className="field">
                <span>Cover title</span>
                <input value={coverTitle} onChange={(event) => setCoverTitle(event.target.value)} />
              </label>
              <label className="field">
                <span>Subtitle</span>
                <input
                  placeholder="Optional"
                  value={coverSubtitle}
                  onChange={(event) => setCoverSubtitle(event.target.value)}
                />
              </label>
              <label className="field">
                <span>Cover style</span>
                <select value={coverStyle} onChange={(event) => setCoverStyle(event.target.value)}>
                  <option>Classic</option>
                  <option>Modern</option>
                  <option>Minimal</option>
                  <option>Editorial</option>
                </select>
              </label>
              <label className="field">
                <span>Cover image</span>
                <select value={coverImageId} onChange={(event) => setCoverImageId(event.target.value)}>
                  <option value="">Use first uploaded image</option>
                  {images.map((image) => (
                    <option key={image.id} value={image.id}>
                      {image.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className={`cover-preview ${coverStyle.toLowerCase()}`}>
              {coverImage ? <img src={coverImage.src} alt="Selected cover" /> : null}
              <div className="cover-preview-overlay">
                <p>{coverStyle}</p>
                <h3>{coverTitle || 'Album title'}</h3>
                {coverSubtitle ? <span>{coverSubtitle}</span> : null}
              </div>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="fabric-builder-panel">
            <div className="inline-heading">
              <div>
                <h2>Page editor</h2>
                <p className="muted-text">
                  Edit each album page with Fabric.js. Add images, enter text, drag elements and resize them directly on
                  the page canvas.
                </p>
              </div>
              <button type="button" className="secondary-button" onClick={addPage}>
                Add page
              </button>
            </div>

            {selectedPage ? (
              <FabricPageEditor
                key={selectedPage.id}
                page={selectedPage}
                images={images}
                imageAddRequest={imageAddRequest}
                onImageAddHandled={handleImageAddHandled}
                onSavePage={updatePageDesign}
              />
            ) : null}

            <div className="fabric-bottom-dock">
              <section>
                <div className="bottom-dock-heading">
                  <h3>Album pages</h3>
                  <span>{pageDesigns.length} page{pageDesigns.length === 1 ? '' : 's'}</span>
                </div>
                <div className="page-thumb-strip">
                  {pageDesigns.map((page, index) => (
                    <article key={page.id} className={`page-thumb-card ${page.id === selectedPageId ? 'active' : ''}`}>
                      <button type="button" onClick={() => setSelectedPageId(page.id)}>
                        <div className="page-thumb-preview">
                          {page.previewSrc ? <img src={page.previewSrc} alt={page.title} /> : <span>Blank</span>}
                        </div>
                        <strong>{page.title || `Page ${index + 1}`}</strong>
                      </button>
                      <input
                        value={page.title}
                        aria-label={`Page ${index + 1} title`}
                        onChange={(event) => updatePageDesign(page.id, { title: event.target.value })}
                      />
                      {pageDesigns.length > 1 ? (
                        <button type="button" className="text-button" onClick={() => removePage(page.id)}>
                          Remove
                        </button>
                      ) : null}
                    </article>
                  ))}
                </div>
              </section>

              <section>
                <div className="bottom-dock-heading">
                  <h3>Selected images</h3>
                  <span>Click to add to {selectedPage?.title || 'page'}</span>
                </div>
                <div className="image-thumb-strip">
                  {images.map((image) => (
                    <button
                      key={image.id}
                      type="button"
                      className="image-thumb-button"
                      onClick={() => addImageToSelectedPage(image.id)}
                    >
                      <img src={image.src} alt={image.name} />
                      <span>{image.name}</span>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div>
            <h2>Preview album</h2>
            <p className="muted-text">
              Open the preview modal to flip the album like a real book, starting from the front cover through to
              the back cover.
            </p>

            <div className="album-preview-layout modal-preview-layout">
              <div className="preview-launch-panel">
                <div className="preview-book-stack" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <div>
                  <p className="preview-kicker">Interactive page flip preview</p>
                  <h3>Review your edited pages in book format</h3>
                  <p className="muted-text">
                    Each Fabric.js page is saved as a preview image and rendered as a separate page leaf in the flipbook.
                  </p>
                </div>
                <div className="preview-action-row">
                  <button type="button" className="primary-button" onClick={openPreview} disabled={isPreparingPreview}>
                    {isPreparingPreview ? 'Preparing preview...' : 'Open page-flip preview'}
                  </button>
                  <button type="button" className="secondary-button" onClick={handleDownloadPdf} disabled={isGeneratingPdf}>
                    {isGeneratingPdf ? 'Generating PDF...' : 'Download PDF preview'}
                  </button>
                </div>
              </div>

              <div className="preview-summary">
                <h3>Order details</h3>
                <dl>
                  <div>
                    <dt>Product</dt>
                    <dd>{product.title}</dd>
                  </div>
                  <div>
                    <dt>Option</dt>
                    <dd>{selectedVariant ? getVariantLabel(selectedVariant) : '-'}</dd>
                  </div>
                  <div>
                    <dt>Quantity</dt>
                    <dd>{quantity}</dd>
                  </div>
                  <div>
                    <dt>Images</dt>
                    <dd>{images.length}</dd>
                  </div>
                  <div>
                    <dt>Edited pages</dt>
                    <dd>{pageDesigns.length}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        ) : null}

        <div className="builder-actions">
          <button type="button" className="secondary-button" onClick={goBack} disabled={step === 0}>
            Back
          </button>
          {step < STEPS.length - 1 ? (
            <button type="button" className="primary-button" onClick={goNext} disabled={!canContinue}>
              Continue
            </button>
          ) : (
            <div className="final-action-group">
              <button type="button" className="secondary-button" onClick={handleDownloadPdf} disabled={isGeneratingPdf}>
                {isGeneratingPdf ? 'Generating PDF...' : 'Download PDF'}
              </button>
              <button type="button" className="primary-button" onClick={handleAddToCart} disabled={isCartLoading || !canContinue}>
                {isCartLoading ? 'Adding...' : 'Add album to cart'}
              </button>
            </div>
          )}
        </div>
      </section>

      {isPreviewOpen ? (
        <div className="preview-modal-backdrop" role="presentation" onMouseDown={() => setIsPreviewOpen(false)}>
          <section
            className="preview-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="album-preview-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="preview-modal-header">
              <div>
                <p className="preview-kicker">Album preview</p>
                <h2 id="album-preview-title">{coverTitle || product.title}</h2>
                <span>
                  Page {currentBookPage + 1} of {totalFlipbookLeaves}
                </span>
              </div>
              <button type="button" className="modal-close-button" onClick={() => setIsPreviewOpen(false)} aria-label="Close preview">
                ×
              </button>
            </div>

            <div className="real-flipbook-stage">
              <HTMLFlipBook
                width={420}
                height={560}
                size="stretch"
                minWidth={280}
                maxWidth={460}
                minHeight={380}
                maxHeight={640}
                startPage={0}
                drawShadow={true}
                flippingTime={700}
                usePortrait={true}
                startZIndex={30}
                autoSize={true}
                maxShadowOpacity={0.45}
                showCover={true}
                mobileScrollSupport={true}
                clickEventForward={true}
                useMouseEvents={true}
                swipeDistance={30}
                showPageCorners={true}
                disableFlipByClick={false}
                className="album-flipbook"
                style={{ margin: '0 auto' }}
                onFlip={(event: { data: number }) => setCurrentBookPage(event.data)}
                onInit={(event: { data?: { page?: number } }) => setCurrentBookPage(event.data?.page ?? 0)}
                onChangeOrientation={() => undefined}
                onChangeState={() => undefined}
                onUpdate={() => undefined}
                renderOnlyPageLengthChange={false}
                ref={pageFlipRef}
              >
                <FlipCoverPage
                  type="front"
                  coverStyle={coverStyle}
                  coverTitle={coverTitle}
                  coverSubtitle={coverSubtitle}
                  coverImage={coverImage}
                  productTitle={product.title}
                  albumOption={albumOption}
                />

                {bookPages.map((page) => (
                  <FlipAlbumPage key={page.id} page={page} />
                ))}

                <FlipCoverPage
                  type="back"
                  coverStyle={coverStyle}
                  coverTitle={coverTitle}
                  coverSubtitle={coverSubtitle}
                  coverImage={coverImage}
                  productTitle={product.title}
                  albumOption={albumOption}
                />
              </HTMLFlipBook>
            </div>

            <div className="flipbook-controls">
              <button type="button" className="secondary-button" onClick={flipPrev} disabled={currentBookPage === 0}>
                Previous
              </button>
              <div className="flipbook-dots" aria-label="Flipbook pages">
                {Array.from({ length: totalFlipbookLeaves }).map((_, index) => (
                  <button
                    key={index}
                    type="button"
                    className={index === currentBookPage ? 'active' : ''}
                    aria-label={`Go to page ${index + 1}`}
                    onClick={() => flipToPage(index)}
                  />
                ))}
              </div>
              <button
                type="button"
                className="primary-button"
                onClick={flipNext}
                disabled={currentBookPage === totalFlipbookLeaves - 1}
              >
                Next
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
}
