import { useRef, useState } from "react";
import { Camera, ImagePlus, Link2, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { FounderAvatar } from "@/components/ping/Avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { takePhoto } from "@/lib/native";
import { validateMediaUpload } from "@/lib/shield";
import { buildPublicMediaPath, uploadUserMedia } from "@/lib/storage";
import { cn } from "@/lib/utils";

interface ImageUploadFieldProps {
  value: string;
  onChange: (url: string) => void;
  userId?: string | undefined;
  folder: "avatars" | "hubs" | "signals";
  label?: string | undefined;
  placeholder?: string | undefined;
  fallbackName?: string | undefined;
  shape?: "circle" | "rounded" | undefined;
  inputId?: string | undefined;
  disabled?: boolean | undefined;
  error?: string | undefined;
  compact?: boolean | undefined;
}

export function ImageUploadField({
  value,
  onChange,
  userId,
  folder,
  label = "Image",
  placeholder = "https://…",
  fallbackName = "Ping",
  shape = "rounded",
  inputId,
  disabled = false,
  error,
  compact = false,
}: ImageUploadFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showUrlField, setShowUrlField] = useState(false);

  const uploadFile = async (file: File) => {
    if (!userId) {
      toast.error("Please sign in to upload images.");
      return;
    }

    const check = validateMediaUpload(
      { type: file.type, size: file.size, name: file.name },
      "image",
    );
    if (!check.valid) {
      const msg = check.error || "Invalid image file.";
      setUploadError(msg);
      toast.error(msg);
      return;
    }

    setUploading(true);
    setUploadError(null);
    try {
      const path = buildPublicMediaPath(userId, folder, file.name, "jpg");
      const url = await uploadUserMedia(path, file, {
        cacheControl: "31536000",
        upsert: false,
        ownerId: userId,
        optimizeImage: { maxDimension: folder === "avatars" ? 512 : 1600, quality: 0.84 },
      });
      onChange(url);
      toast.success("Image uploaded");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Image upload failed.";
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      void uploadFile(file);
    }
  };

  const handleTakePhoto = async () => {
    const file = await takePhoto();
    if (file) {
      await uploadFile(file);
    }
  };

  const displayError = error || uploadError;

  return (
    <div className="space-y-2.5">
      {label && (
        <Label
          htmlFor={inputId}
          className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
        >
          {label}
        </Label>
      )}
      <div
        className={cn(
          "flex flex-col sm:flex-row sm:items-center gap-3.5 rounded-[1.35rem] border border-border/70 bg-secondary/35 transition-colors hover:border-primary/40",
          compact ? "p-3" : "p-4",
        )}
      >
        {/* Tactile tap-to-upload visual preview */}
        <button
          type="button"
          disabled={uploading || disabled}
          onClick={() => fileInputRef.current?.click()}
          aria-label={`Upload ${label || "image"}`}
          className={cn(
            "group relative shrink-0 overflow-hidden border border-border/80 bg-card text-primary transition-all hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            shape === "circle" ? "size-16 rounded-full" : "size-16 rounded-2xl",
          )}
        >
          {shape === "circle" ? (
            <FounderAvatar name={fallbackName} src={value || null} size="lg" />
          ) : value ? (
            <img src={value} alt={fallbackName} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-primary/10 text-primary">
              <ImagePlus className="size-5" />
            </div>
          )}
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100"
          >
            {uploading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Camera className="size-4" />
            )}
          </span>
        </button>

        <div className="flex-1 min-w-0 space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
            className="hidden"
            onChange={handleFileChange}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={uploading || disabled}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-xl text-xs gap-1.5 min-h-[38px] font-semibold"
            >
              {uploading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}
              {uploading ? "Uploading…" : value ? "Change photo" : "Choose photo"}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading || disabled}
              onClick={() => void handleTakePhoto()}
              className="rounded-xl text-xs gap-1.5 min-h-[38px]"
            >
              <Camera className="size-3.5" /> Camera
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={uploading || disabled}
              onClick={() => setShowUrlField((v) => !v)}
              className="rounded-xl text-xs text-muted-foreground min-h-[38px] gap-1"
            >
              <Link2 className="size-3.5" /> {showUrlField ? "Hide URL" : "Paste URL"}
            </Button>

            {value && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={uploading || disabled}
                onClick={() => {
                  onChange("");
                  setUploadError(null);
                }}
                className="rounded-xl text-xs text-muted-foreground hover:text-destructive min-h-[38px] gap-1"
              >
                <X className="size-3.5" /> Remove
              </Button>
            )}
          </div>

          {(showUrlField || Boolean(error)) && (
            <Input
              id={inputId}
              type="url"
              value={value}
              onChange={(e) => {
                setUploadError(null);
                onChange(e.target.value);
              }}
              placeholder={placeholder}
              disabled={uploading || disabled}
              className="h-9 rounded-xl text-xs bg-card"
            />
          )}
        </div>
      </div>

      {displayError && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {displayError}
        </p>
      )}
    </div>
  );
}
