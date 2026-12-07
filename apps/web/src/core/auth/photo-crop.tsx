import { profilePhotoSize } from "@ibso/shared";
import { useEffect, useRef, useState } from "react";
import { Field, Input } from "../../ui";

const maxSourceBytes = 10 * 1024 * 1024;
const fileTypes = ["image/jpeg", "image/png", "image/webp"];

export function PhotoCrop({
  canvas,
  onReady,
  disabled,
}: {
  canvas: React.RefObject<HTMLCanvasElement | null>;
  onReady: (ready: boolean) => void;
  disabled: boolean;
}) {
  const [image, setImage] = useState<ImageBitmap>();
  const [zoom, setZoom] = useState(1);
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);
  const [error, setError] = useState<string>();
  const request = useRef(0);

  useEffect(() => {
    return () => {
      request.current += 1;
    };
  }, []);

  useEffect(() => () => image?.close(), [image]);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!image || !context) return;
    const crop = Math.min(image.width, image.height) / zoom;
    const left = ((image.width - crop) * x) / 100;
    const top = ((image.height - crop) * y) / 100;
    context.clearRect(0, 0, profilePhotoSize, profilePhotoSize);
    context.drawImage(
      image,
      left,
      top,
      crop,
      crop,
      0,
      0,
      profilePhotoSize,
      profilePhotoSize,
    );
    onReady(true);
  }, [canvas, image, onReady, x, y, zoom]);

  async function load(file: File | undefined) {
    const id = ++request.current;
    onReady(false);
    setImage(undefined);
    if (!file) return;
    if (!fileTypes.includes(file.type) || file.size > maxSourceBytes) {
      setError("Bitte JPEG, PNG oder WebP mit höchstens 10 MB auswählen.");
      return;
    }
    setError(undefined);
    try {
      const bitmap = await createImageBitmap(file);
      if (id !== request.current) {
        bitmap.close();
        return;
      }
      setX(50);
      setY(50);
      setZoom(1);
      setImage(bitmap);
    } catch {
      if (id === request.current)
        setError("Das Foto konnte nicht geöffnet werden.");
    }
  }

  const controls = [
    {
      key: "zoom",
      label: "Vergrößerung",
      min: 1,
      max: 3,
      step: 0.05,
      value: zoom,
      change: setZoom,
    },
    {
      key: "x",
      label: "Horizontaler Ausschnitt",
      min: 0,
      max: 100,
      step: 1,
      value: x,
      change: setX,
    },
    {
      key: "y",
      label: "Vertikaler Ausschnitt",
      min: 0,
      max: 100,
      step: 1,
      value: y,
      change: setY,
    },
  ];

  return (
    <div className="space-y-3">
      <Field
        htmlFor="staff-photo"
        label="Profilfoto"
        required
        hint="JPEG, PNG oder WebP bis 10 MB"
        error={error}
      >
        <Input
          id="staff-photo"
          type="file"
          accept={fileTypes.join(",")}
          disabled={disabled}
          onChange={(event) => void load(event.target.files?.[0])}
        />
      </Field>
      {image && (
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <canvas
            ref={canvas}
            width={profilePhotoSize}
            height={profilePhotoSize}
            aria-label="Vorschau des quadratischen Profilfotos"
            className="aspect-square w-full max-w-48 border-[length:var(--border)] border-line bg-surface-2"
          />
          <div className="space-y-2">
            {controls.map(({ key, label, min, max, step, value, change }) => (
              <Field key={key} htmlFor={`staff-crop-${key}`} label={label}>
                <Input
                  type="range"
                  id={`staff-crop-${key}`}
                  min={min}
                  max={max}
                  step={step}
                  value={value}
                  disabled={disabled}
                  onChange={(event) => change(event.target.valueAsNumber)}
                  className="accent-orange"
                />
              </Field>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
