#!/usr/bin/env bash
# Run as a regular user with DISPLAY pointing at Xvfb. Never let XWayland or
# a Vulkan ICD mask a broken native Wayland / OpenGL path.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
scratch=$(mktemp -d)
trap 'if [[ -n ${weston_pid:-} ]]; then kill "$weston_pid" 2>/dev/null || :; wait "$weston_pid" || :; fi; rm -rf "$scratch"' EXIT
export XDG_RUNTIME_DIR="$scratch" LIBGL_ALWAYS_SOFTWARE=1
export VK_DRIVER_FILES="$scratch/no-driver.json" VK_ICD_FILENAMES="$scratch/no-driver.json"
unset WAYLAND_DISPLAY WAYLAND_SOCKET GPUI_HEADLESS

echo 'X11, software OpenGL, no Vulkan driver'
dbus-run-session -- python3 -B "$here/native.py" /usr/bin/little-workshop

echo 'Wayland, software OpenGL, no X display or Vulkan driver'
# GPUI requires a wl_seat. Older Weston can use Xvfb as its input source.
backend=(--backend=x11)
if weston --help | grep -- '--fake-seat' >/dev/null; then
  backend=(--backend=headless --fake-seat)
fi
weston "${backend[@]}" --no-config --renderer=pixman --width=1366 --height=900 \
  --socket=wayland-workshop --idle-time=0 >"$scratch/weston.log" 2>&1 &
weston_pid=$!
unset DISPLAY XAUTHORITY
export WAYLAND_DISPLAY=wayland-workshop XDG_SESSION_TYPE=wayland
for attempt in {1..150}; do
  [[ ! -S "$scratch/$WAYLAND_DISPLAY" ]] || break
  kill -0 "$weston_pid" 2>/dev/null || break
  sleep .1
done
if [[ ! -S "$scratch/$WAYLAND_DISPLAY" ]] ||
   ! dbus-run-session -- python3 -B "$here/native.py" /usr/bin/little-workshop; then
  cat "$scratch/weston.log" >&2
  exit 1
fi
