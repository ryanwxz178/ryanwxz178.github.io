#!/usr/bin/env bash
# Package the same verified bytes as the Debian build and test them on Fedora 44.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(awk -F'"' '/^version = / {print $2; exit}' Cargo.toml)
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/payload" "$work/result"
dpkg-deb --extract "dist/LittleWorkshop-$version-linux-amd64.deb" "$work/payload"
cp packaging/little-workshop.spec tests/native.py tests/linux-displays.sh "$work/payload/"
cmp target/release/little-workshop "$work/payload/usr/bin/little-workshop"
image=registry.fedoraproject.org/fedora@sha256:6f6a5b031b043e6fb49b8034eed2728ae6d9954bb776da574e37c9281cdf89f7
docker run --rm -i --platform linux/amd64 --shm-size=512m \
  --volume "$work/payload:/payload:ro" --volume "$work/result:/result" \
  --env VERSION="$version" "$image" /bin/bash -seu <<'FEDORA'
export LANG=C.UTF-8
dnf -y --setopt=install_weak_deps=False install rpm-build coreutils-common file findutils diffutils shadow-utils \
    util-linux dbus-daemon xorg-x11-server-Xvfb weston python3 \
    google-noto-sans-cjk-vf-fonts desktop-file-utils
rpmbuild -bb --define "workshop_version $VERSION" --define '_topdir /tmp/build' /payload/little-workshop.spec
packages=(/tmp/build/RPMS/x86_64/little-workshop-"$VERSION"-*.x86_64.rpm)
[[ ${#packages[@]} == 1 && -f ${packages[0]} ]]
pkg=${packages[0]}
rpm -qpR "$pkg"
if rpm -qpR "$pkg" | grep -Ei 'xorg-x11-server|vulkan'; then exit 1; fi
dnf -y --setopt=install_weak_deps=False install "$pkg"
cmp /payload/usr/bin/little-workshop /usr/bin/little-workshop
desktop-file-validate /usr/share/applications/little-workshop.desktop
rpm -V little-workshop
useradd --create-home tester
runuser -u tester -- bash -seu <<'TEST'
cd "$HOME"
export LIBGL_ALWAYS_SOFTWARE=1 DISPLAY=:87 XDG_RUNTIME_DIR="$(mktemp -d)"
Xvfb "$DISPLAY" -screen 0 1366x900x24 -nolisten tcp >"$HOME/x11.log" 2>&1 &
pid=$!
trap 'kill "$pid" || true' EXIT
for attempt in {1..100}; do
  [[ ! -S /tmp/.X11-unix/X87 ]] || break
  kill -0 "$pid" || { cat "$HOME/x11.log"; exit 1; }
  sleep .1
done
bash /payload/linux-displays.sh
TEST
rpm -e little-workshop
test ! -e /usr/bin/little-workshop
cp "$pkg" /result/workshop.rpm
FEDORA
install -m644 "$work/result/workshop.rpm" "dist/LittleWorkshop-$version-linux-x86_64.rpm"
