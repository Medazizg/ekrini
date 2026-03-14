/**
 * imageUtils.ts — Shared image pick, compress, and upload utilities.
 *
 * All images are compressed to WebP for optimal file size vs quality.
 * The blob upload approach works identically on iOS, Android, and Web.
 */

import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Alert } from "react-native";
import { supabase } from "../services/supabase";

// ── Presets ──────────────────────────────────────────────────────────────────

export type ImagePreset = "property" | "avatar" | "message" | "screenshot";

const PRESETS: Record<
  ImagePreset,
  { maxWidth: number; maxHeight?: number; quality: number }
> = {
  property:   { maxWidth: 1280,              quality: 0.82 },
  avatar:     { maxWidth: 400, maxHeight: 400, quality: 0.80 },
  message:    { maxWidth: 1080,              quality: 0.78 },
  screenshot: { maxWidth: 1280,              quality: 0.75 },
};

// ── compressImage ─────────────────────────────────────────────────────────────

/**
 * Compress a URI that was already obtained (e.g. from a picker in a component).
 * Does not call ImagePicker — safe to use inside hooks and mutations.
 * Returns the compressed local URI.
 */
export async function compressImage(
  uri: string,
  preset: ImagePreset
): Promise<string> {
  const { maxWidth, maxHeight, quality } = PRESETS[preset];

  // We need dimensions to decide whether to resize
  const info = await ImageManipulator.manipulateAsync(uri, [], {
    compress: 1,
    format: ImageManipulator.SaveFormat.WEBP,
  });

  const actions: ImageManipulator.Action[] = [];

  if (preset === "avatar") {
    actions.push({ resize: { width: maxWidth, height: maxHeight! } });
  } else if ((info.width ?? 0) > maxWidth) {
    actions.push({ resize: { width: maxWidth } });
  }

  const result = await ImageManipulator.manipulateAsync(uri, actions, {
    compress: quality,
    format: ImageManipulator.SaveFormat.WEBP,
  });

  return result.uri;
}

// ── pickAndCompress ───────────────────────────────────────────────────────────

export interface PickedImage {
  uri: string;
  width: number;
  height: number;
}

export interface PickOptions {
  preset: ImagePreset;
  /** Max images to select (default: 1) */
  limit?: number;
  /**
   * When true, shows an ActionSheet letting the user choose Camera or Library.
   * Default: false (library only).
   */
  allowsCamera?: boolean;
}

/**
 * Request permission, launch image picker, compress all selected images.
 * Returns null if the user cancelled or denied permission.
 */
export async function pickAndCompress(
  options: PickOptions
): Promise<PickedImage[] | null> {
  const { preset, limit = 1, allowsCamera = false } = options;
  const isAvatar = preset === "avatar";

  // ── Decide source ────────────────────────────────────────────────────────
  let useCamera = false;
  if (allowsCamera) {
    const choice = await new Promise<"camera" | "library" | "cancel">(
      (resolve) => {
        Alert.alert(
          "Attach Image",
          undefined,
          [
            { text: "Take Photo", onPress: () => resolve("camera") },
            { text: "Choose from Library", onPress: () => resolve("library") },
            {
              text: "Cancel",
              style: "cancel",
              onPress: () => resolve("cancel"),
            },
          ],
          { cancelable: true, onDismiss: () => resolve("cancel") }
        );
      }
    );
    if (choice === "cancel") return null;
    useCamera = choice === "camera";
  }

  // ── Request permissions ──────────────────────────────────────────────────
  if (useCamera) {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Camera access is required to take photos.");
      return null;
    }
  } else {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Photo library access is required.");
      return null;
    }
  }

  // ── Launch picker ────────────────────────────────────────────────────────
  const result = useCamera
    ? await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: isAvatar,
        aspect: isAvatar ? [1, 1] : undefined,
        quality: 1,
      })
    : await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: isAvatar,
        aspect: isAvatar ? [1, 1] : undefined,
        allowsMultipleSelection: !isAvatar && limit > 1,
        selectionLimit: isAvatar ? 1 : limit,
        quality: 1,
      });

  if (result.canceled) return null;

  // ── Compress each asset ──────────────────────────────────────────────────
  const { maxWidth, maxHeight, quality } = PRESETS[preset];
  const picked: PickedImage[] = [];

  for (const asset of result.assets) {
    const actions: ImageManipulator.Action[] = [];

    if (preset === "avatar") {
      actions.push({ resize: { width: maxWidth, height: maxHeight! } });
    } else if ((asset.width ?? 0) > maxWidth) {
      actions.push({ resize: { width: maxWidth } });
    }

    const compressed = await ImageManipulator.manipulateAsync(
      asset.uri,
      actions,
      { compress: quality, format: ImageManipulator.SaveFormat.WEBP }
    );

    picked.push({
      uri: compressed.uri,
      width: compressed.width,
      height: compressed.height,
    });
  }

  return picked;
}

// ── uploadToStorage ───────────────────────────────────────────────────────────

export interface UploadOptions {
  bucket: string;
  path: string;
  upsert?: boolean;
}

/**
 * Upload a local URI (file://, content://, or blob:) to Supabase Storage.
 * Works on iOS, Android, and Web without platform branching.
 * Returns the public URL.
 */
export async function uploadToStorage(
  uri: string,
  options: UploadOptions
): Promise<string> {
  const { bucket, path, upsert = false } = options;

  const response = await fetch(uri);
  const blob = await response.blob();

  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, blob, { contentType: "image/webp", upsert });

  if (error) throw error;

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

// ── pickCompressAndUpload ─────────────────────────────────────────────────────

export interface PickUploadOptions {
  bucket: string;
  userId: string;
  /** Optional prefix inside the bucket, e.g. "cars/" */
  pathPrefix?: string;
  upsert?: boolean;
}

/**
 * Convenience wrapper: pick + compress + upload in one call.
 * Returns an array of public URLs (one per selected image), or null if cancelled.
 */
export async function pickCompressAndUpload(
  pickOptions: PickOptions,
  uploadOptions: PickUploadOptions
): Promise<string[] | null> {
  const picked = await pickAndCompress(pickOptions);
  if (!picked) return null;

  const { bucket, userId, pathPrefix = "", upsert = false } = uploadOptions;
  const urls: string[] = [];

  for (let i = 0; i < picked.length; i++) {
    const path = `${pathPrefix}${userId}/${Date.now()}_${i}.webp`;
    const url = await uploadToStorage(picked[i].uri, { bucket, path, upsert });
    urls.push(url);
  }

  return urls;
}
