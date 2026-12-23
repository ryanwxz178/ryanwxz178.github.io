#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./package.json').version")
test "$(dpkg --print-architecture)" = amd64
mkdir -p dist
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
tree="$root/package"
install -Dm755 target/release/little-workshop "$tree/usr/bin/little-workshop"
install -Dm644 packaging/little-workshop.desktop "$tree/usr/share/applications/little-workshop.desktop"
for size in 32 48 64 128 256 512; do
  dir="$tree/usr/share/icons/hicolor/${size}x${size}/apps"
  mkdir -p "$dir"
  convert packaging/app.png -resize "${size}x${size}" "$dir/little-workshop.png"
done
mkdir -p "$tree/DEBIAN" "$root/debian"
printf 'Source: little-workshop\nSection: utils\nPriority: optional\nMaintainer: Little Workshop <ryanwxz178@users.noreply.github.com>\n' > "$root/debian/control"
deps=$(cd "$root" && dpkg-shlibdeps -O -e"$tree/usr/bin/little-workshop" | sed -n 's/^shlibs:Depends=//p')
test -n "$deps"
deps=$(printf '%s' "$deps" | sed -E 's/libwebkit2gtk-4.1-0 \(>= [^)]+\)/libwebkit2gtk-4.1-0 (>= 2.44)/')
cat > "$tree/DEBIAN/control" <<EOF
Package: little-workshop
Version: $version
Architecture: amd64
Maintainer: Little Workshop <ryanwxz178@users.noreply.github.com>
Section: utils
Priority: optional
Installed-Size: $(du -sk "$tree/usr" | cut -f1)
Homepage: https://ryanwxz178.github.io/
Depends: $deps, libvulkan1, xwayland | xserver-xorg-core, xdg-utils
Recommends: fonts-noto-cjk, mesa-vulkan-drivers, gstreamer1.0-plugins-good, gstreamer1.0-libav
Description: Little Workshop - local document, media and text tools
 Bilingual utility desktop with a searchable library, favorites and arcade.
 Uses GPUI Kit and WebKitGTK on X11 or XWayland.
EOF
deb="dist/LittleWorkshop-$version-linux-amd64.deb"
dpkg-deb -Zxz --root-owner-group --build "$tree" "$deb"
dpkg-deb --info "$deb"
dpkg-deb --extract "$deb" "$root/check"
cmp target/release/little-workshop "$root/check/usr/bin/little-workshop"
if [[ -x /usr/bin/desktop-file-validate ]]; then desktop-file-validate "$tree/usr/share/applications/little-workshop.desktop"; fi
