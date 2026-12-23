#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(awk -F'"' '/^version = / {print $2; exit}' Cargo.toml)
test "$(dpkg --print-architecture)" = amd64
mkdir -p dist
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
tree="$root/package"
install -Dm755 target/release/little-workshop "$tree/usr/bin/little-workshop"
photo="$tree/usr/lib/little-workshop/photocraft"
python3 scripts/companion.py linux "$photo"
install -Dm644 out/native-licenses.txt "$tree/usr/lib/little-workshop/native-licenses.txt"
printf '\nLittle Workshop modifies wgpu-hal 31.0.1 to support Wayland EGL window surfaces without pbuffers.\n' >> "$tree/usr/lib/little-workshop/native-licenses.txt"
install -Dm644 packaging/little-workshop.desktop "$tree/usr/share/applications/little-workshop.desktop"
for size in 32 48 64 128 256 512; do
  dir="$tree/usr/share/icons/hicolor/${size}x${size}/apps"
  mkdir -p "$dir"
  convert packaging/app.png -resize "${size}x${size}" -strip "$dir/little-workshop.png"
done
mkdir -p "$tree/DEBIAN" "$root/debian"
printf 'Source: little-workshop\nSection: utils\nPriority: optional\nMaintainer: Little Workshop <ryanwxz178@users.noreply.github.com>\n' > "$root/debian/control"
deps=$(cd "$root" && dpkg-shlibdeps -O -e"$tree/usr/bin/little-workshop" -e"$photo/bin/photocraft" -e"$photo/bin/photocraft-cli" | sed -n 's/^shlibs:Depends=//p')
test -n "$deps"
cat > "$tree/DEBIAN/control" <<EOF
Package: little-workshop
Version: $version-2
Architecture: amd64
Maintainer: Little Workshop <ryanwxz178@users.noreply.github.com>
Section: utils
Priority: optional
Installed-Size: $(du -sk "$tree/usr" | cut -f1)
Homepage: https://ryanwxz178.github.io/
Depends: $deps, xdg-desktop-portal, xdg-utils, libx11-xcb1, libegl1, libegl-mesa0, libgl1, libgl1-mesa-dri, libgles2, libxcursor1, libxrandr2, libxi6, libxinerama1, libxfixes3, libwayland-client0, libwayland-cursor0, libwayland-egl1, libfontconfig1
Recommends: fonts-noto-cjk, xdg-desktop-portal-gtk
Suggests: libvulkan1, mesa-vulkan-drivers
Description: Little Workshop - local document, media and text tools
 Bilingual utility desktop with a searchable library, favorites and arcade.
 Includes a native GPUI Kit interface and a local PhotoCraft image editor.
 Runs on Wayland or X11 with Vulkan or OpenGL, including Mesa software rendering.
EOF
deb="dist/LittleWorkshop-$version-linux-amd64.deb"
dpkg-deb -Zxz -z5 --threads-max=2 --root-owner-group --build "$tree" "$deb"
dpkg-deb --info "$deb"
dpkg-deb --extract "$deb" "$root/check"
cmp target/release/little-workshop "$root/check/usr/bin/little-workshop"
if [[ -x /usr/bin/desktop-file-validate ]]; then desktop-file-validate "$tree/usr/share/applications/little-workshop.desktop"; fi

cmp "$photo/bin/photocraft" "$root/check/usr/lib/little-workshop/photocraft/bin/photocraft"
