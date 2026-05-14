import { useEffect, useRef, useState } from 'react';
import { Canvas, FabricImage, Rect, Textbox } from 'fabric';
import type { AlbumImage, AlbumPageDesign } from '../types/album';

type ImageAddRequest = {
  requestId: string;
  imageId: string;
} | null;

type FabricPageEditorProps = {
  page: AlbumPageDesign;
  images: AlbumImage[];
  imageAddRequest: ImageAddRequest;
  onImageAddHandled: (requestId: string) => void;
  onSavePage: (pageId: string, updates: Partial<AlbumPageDesign>) => void;
};

const CANVAS_WIDTH = 420;
const CANVAS_HEIGHT = 560;

function addPageBackground(canvas: Canvas) {
  const existingBackground = canvas.getObjects().find((object) => object.get('name') === 'page-background');

  if (existingBackground) return;

  const background = new Rect({
    name: 'page-background',
    left: 0,
    top: 0,
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
    fill: '#fffaf3',
    selectable: false,
    evented: false,
    excludeFromExport: false,
  });

  const safeArea = new Rect({
    name: 'safe-area-guide',
    left: 24,
    top: 24,
    width: CANVAS_WIDTH - 48,
    height: CANVAS_HEIGHT - 48,
    fill: 'transparent',
    stroke: '#d9c8ad',
    strokeDashArray: [8, 8],
    selectable: false,
    evented: false,
    excludeFromExport: true,
  });

  canvas.add(background);
  canvas.add(safeArea);
  canvas.sendObjectToBack(safeArea);
  canvas.sendObjectToBack(background);
}

function getObjectCount(canvas: Canvas | null) {
  if (!canvas) return 0;
  return canvas.getObjects().filter((object) => !['page-background', 'safe-area-guide'].includes(String(object.get('name')))).length;
}

export function FabricPageEditor({
  page,
  images,
  imageAddRequest,
  onImageAddHandled,
  onSavePage,
}: FabricPageEditorProps) {
  const canvasElementRef = useRef<HTMLCanvasElement | null>(null);
  const fabricCanvasRef = useRef<Canvas | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const [objectCount, setObjectCount] = useState(0);
  const [selectedObjectLabel, setSelectedObjectLabel] = useState('No object selected');

  useEffect(() => {
    if (!canvasElementRef.current) return;

    let isCancelled = false;
    const canvas = new Canvas(canvasElementRef.current, {
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      backgroundColor: '#fffaf3',
      preserveObjectStacking: true,
      selection: true,
    });

    fabricCanvasRef.current = canvas;

    const savePage = () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }

      saveTimerRef.current = window.setTimeout(() => {
        if (isCancelled || canvas.disposed) return;
        const safeArea = canvas.getObjects().find((object) => object.get('name') === 'safe-area-guide');
        const originalSafeAreaVisibility = safeArea?.visible ?? true;
        if (safeArea) {
          safeArea.visible = false;
          canvas.renderAll();
        }
        const json = canvas.toJSON();
        const previewSrc = canvas.toDataURL({ format: 'jpeg', quality: 0.88, multiplier: 1 });
        if (safeArea) {
          safeArea.visible = originalSafeAreaVisibility;
          canvas.renderAll();
        }
        setObjectCount(getObjectCount(canvas));
        onSavePage(page.id, {
          json,
          previewSrc,
          updatedAt: new Date().toISOString(),
        });
      }, 180);
    };

    const updateSelectionLabel = () => {
      const activeObject = canvas.getActiveObject();
      if (!activeObject) {
        setSelectedObjectLabel('No object selected');
        return;
      }
      const objectType = activeObject.type === 'textbox' ? 'Text box' : activeObject.type === 'image' ? 'Image' : activeObject.type;
      setSelectedObjectLabel(`${objectType} selected`);
    };

    async function initialiseCanvas() {
      try {
        if (page.json) {
          await canvas.loadFromJSON(page.json);
          addPageBackground(canvas);
        } else {
          addPageBackground(canvas);
        }

        canvas.renderAll();
        setObjectCount(getObjectCount(canvas));

        if (!page.json && !page.previewSrc) {
          savePage();
        }
      } catch (error) {
        console.error('Unable to load Fabric page JSON', error);
        canvas.clear();
        addPageBackground(canvas);
        canvas.renderAll();
        savePage();
      }
    }

    canvas.on('object:added', savePage);
    canvas.on('object:modified', savePage);
    canvas.on('object:removed', savePage);
    canvas.on('selection:created', updateSelectionLabel);
    canvas.on('selection:updated', updateSelectionLabel);
    canvas.on('selection:cleared', updateSelectionLabel);

    void initialiseCanvas();

    return () => {
      isCancelled = true;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      canvas.off('object:added', savePage);
      canvas.off('object:modified', savePage);
      canvas.off('object:removed', savePage);
      canvas.off('selection:created', updateSelectionLabel);
      canvas.off('selection:updated', updateSelectionLabel);
      canvas.off('selection:cleared', updateSelectionLabel);
      void canvas.dispose();
      if (fabricCanvasRef.current === canvas) {
        fabricCanvasRef.current = null;
      }
    };
  }, [page.id]);

  useEffect(() => {
    if (!imageAddRequest) return;
    const canvas = fabricCanvasRef.current;
    const image = images.find((item) => item.id === imageAddRequest.imageId);

    if (!canvas || !image) return;

    const canvasInstance = canvas;
    const imageToAdd = image;
    const requestId = imageAddRequest.requestId;
    let isCancelled = false;

    async function addImageToCanvas() {
      try {
        const fabricImage = await FabricImage.fromURL(imageToAdd.src);
        if (isCancelled || canvasInstance.disposed) return;

        const maxWidth = CANVAS_WIDTH * 0.72;
        const maxHeight = CANVAS_HEIGHT * 0.58;
        const scale = Math.min(maxWidth / fabricImage.width, maxHeight / fabricImage.height, 1);

        fabricImage.set({
          left: CANVAS_WIDTH / 2 - (fabricImage.width * scale) / 2,
          top: CANVAS_HEIGHT / 2 - (fabricImage.height * scale) / 2,
          scaleX: scale,
          scaleY: scale,
          cornerStyle: 'circle',
          cornerColor: '#152033',
          transparentCorners: false,
        });

        canvasInstance.add(fabricImage);
        canvasInstance.setActiveObject(fabricImage);
        canvasInstance.renderAll();
      } catch (error) {
        console.error('Unable to add image to Fabric page', error);
      } finally {
        onImageAddHandled(requestId);
      }
    }

    void addImageToCanvas();

    return () => {
      isCancelled = true;
    };
  }, [imageAddRequest, images, onImageAddHandled]);

  function addText() {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const text = new Textbox('Double click to edit', {
      left: 54,
      top: 54,
      width: CANVAS_WIDTH - 108,
      fontSize: 30,
      fontFamily: 'Georgia, serif',
      fill: '#152033',
      textAlign: 'center',
      cornerStyle: 'circle',
      cornerColor: '#152033',
      transparentCorners: false,
    });

    canvas.add(text);
    canvas.setActiveObject(text);
    canvas.renderAll();
  }

  function deleteSelected() {
    const canvas = fabricCanvasRef.current;
    const activeObject = canvas?.getActiveObject();
    if (!canvas || !activeObject) return;

    canvas.remove(activeObject);
    canvas.discardActiveObject();
    canvas.renderAll();
  }

  function bringForward() {
    const canvas = fabricCanvasRef.current;
    const activeObject = canvas?.getActiveObject();
    if (!canvas || !activeObject) return;

    canvas.bringObjectForward(activeObject);
    canvas.renderAll();
    canvas.fire('object:modified');
  }

  function sendBackward() {
    const canvas = fabricCanvasRef.current;
    const activeObject = canvas?.getActiveObject();
    if (!canvas || !activeObject) return;

    canvas.sendObjectBackwards(activeObject);
    const background = canvas.getObjects().find((object) => object.get('name') === 'page-background');
    const safeArea = canvas.getObjects().find((object) => object.get('name') === 'safe-area-guide');
    if (background) canvas.sendObjectToBack(background);
    if (safeArea) canvas.sendObjectToBack(safeArea);
    canvas.renderAll();
    canvas.fire('object:modified');
  }

  function clearPage() {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    canvas.getObjects().forEach((object) => canvas.remove(object));
    addPageBackground(canvas);
    canvas.discardActiveObject();
    canvas.renderAll();
    canvas.fire('object:modified');
  }

  return (
    <div className="fabric-editor-card">
      <div className="fabric-editor-toolbar">
        <div>
          <p className="preview-kicker">Editing</p>
          <h3>{page.title}</h3>
          <span>{selectedObjectLabel} · {objectCount} editable item{objectCount === 1 ? '' : 's'}</span>
        </div>
        <div className="fabric-toolbar-actions">
          <button type="button" className="secondary-button" onClick={addText}>Add text</button>
          <button type="button" className="secondary-button" onClick={bringForward}>Bring forward</button>
          <button type="button" className="secondary-button" onClick={sendBackward}>Send back</button>
          <button type="button" className="secondary-button danger-soft" onClick={deleteSelected}>Delete selected</button>
          <button type="button" className="text-button" onClick={clearPage}>Clear page</button>
        </div>
      </div>

      <div className="fabric-canvas-stage">
        <canvas ref={canvasElementRef} />
      </div>

      <p className="muted-text fabric-hint">
        Tip: click an image or text box to move it. Drag the corner handles to resize. Double-click text to edit it.
      </p>
    </div>
  );
}
