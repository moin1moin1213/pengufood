#!/usr/bin/env bash
set -e

SRC="public/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"

echo "1. Generating Customer Icons..."
# Standard icons (any)
convert "$SRC" -filter Lanczos -resize 192x192 public/icon-192.png
convert "$SRC" -filter Lanczos -resize 512x512 public/icon-512.png
convert "$SRC" -filter Lanczos -resize 180x180 public/apple-touch-icon.png
convert "$SRC" -filter Lanczos -resize 96x96 public/badge-96.png

# Maskable icons (80% safe zone centered with white background)
convert "$SRC" -filter Lanczos -resize 140x140 -background white -gravity center -extent 192x192 public/icon-maskable-192.png
convert "$SRC" -filter Lanczos -resize 370x370 -background white -gravity center -extent 512x512 public/icon-maskable-512.png

echo "2. Generating Rider Icons..."
# Rider standard (any)
convert "$SRC" -filter Lanczos -resize 512x512 \
  \( -size 512x512 xc:none -fill "#059669" -draw "roundrectangle 136,416 376,480 20,20" -fill white -font DejaVu-Sans-Bold -pointsize 30 -gravity Center -annotate +0+200 "RIDER" \) \
  -composite public/icon-rider-512.png
convert public/icon-rider-512.png -filter Lanczos -resize 192x192 public/icon-rider-192.png
convert public/icon-rider-512.png -filter Lanczos -resize 180x180 public/apple-touch-icon-rider.png

# Rider maskable (padded safe zone)
convert "$SRC" -filter Lanczos -resize 350x350 \
  \( -size 350x350 xc:none -fill "#059669" -draw "roundrectangle 85,280 265,335 16,16" -fill white -font DejaVu-Sans-Bold -pointsize 24 -gravity Center -annotate +0+138 "RIDER" \) \
  -composite -background white -gravity center -extent 512x512 public/icon-rider-maskable-512.png
convert public/icon-rider-maskable-512.png -filter Lanczos -resize 192x192 public/icon-rider-maskable-192.png

echo "3. Generating Partner Icons..."
# Partner standard (any)
convert "$SRC" -filter Lanczos -resize 512x512 \
  \( -size 512x512 xc:none -fill "#4F46E5" -draw "roundrectangle 116,416 396,480 20,20" -fill white -font DejaVu-Sans-Bold -pointsize 28 -gravity Center -annotate +0+200 "PARTNER" \) \
  -composite public/icon-partner-512.png
convert public/icon-partner-512.png -filter Lanczos -resize 192x192 public/icon-partner-192.png
convert public/icon-partner-512.png -filter Lanczos -resize 180x180 public/apple-touch-icon-partner.png

# Partner maskable (padded safe zone)
convert "$SRC" -filter Lanczos -resize 350x350 \
  \( -size 350x350 xc:none -fill "#4F46E5" -draw "roundrectangle 70,280 280,335 16,16" -fill white -font DejaVu-Sans-Bold -pointsize 22 -gravity Center -annotate +0+138 "PARTNER" \) \
  -composite -background white -gravity center -extent 512x512 public/icon-partner-maskable-512.png
convert public/icon-partner-maskable-512.png -filter Lanczos -resize 192x192 public/icon-partner-maskable-192.png

echo "4. Generating Admin Icons..."
# Admin standard (any) with sleek dark styling
convert "$SRC" -filter Lanczos -resize 512x512 \
  \( -size 512x512 xc:none -fill "#1E293B" -draw "roundrectangle 136,416 376,480 20,20" -fill "#F59E0B" -stroke "#F59E0B" -strokewidth 1 -font DejaVu-Sans-Bold -pointsize 30 -gravity Center -annotate +0+200 "ADMIN" \) \
  -composite public/icon-admin-512.png
convert public/icon-admin-512.png -filter Lanczos -resize 192x192 public/icon-admin-192.png
convert public/icon-admin-512.png -filter Lanczos -resize 180x180 public/apple-touch-icon-admin.png

# Admin maskable (padded safe zone on slate/white)
convert "$SRC" -filter Lanczos -resize 350x350 \
  \( -size 350x350 xc:none -fill "#1E293B" -draw "roundrectangle 85,280 265,335 16,16" -fill "#F59E0B" -stroke "#F59E0B" -strokewidth 1 -font DejaVu-Sans-Bold -pointsize 24 -gravity Center -annotate +0+138 "ADMIN" \) \
  -composite -background white -gravity center -extent 512x512 public/icon-admin-maskable-512.png
convert public/icon-admin-maskable-512.png -filter Lanczos -resize 192x192 public/icon-admin-maskable-192.png

echo "5. Syncing to subproject public directories..."
for dir in rider-app partner-app admin-app; do
  mkdir -p "$dir/public"
  cp -r public/* "$dir/public/"
done

echo "Done! Full PWA icon suite successfully generated."
