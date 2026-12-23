#!/usr/bin/env bash
# Run on the signing Mac only. No Apple credentials are sent to CI.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${APPLE_SIGNING_IDENTITY:?Set the Developer ID Application identity}"
: "${APPLE_KEYCHAIN_PROFILE:?Set the saved notarytool keychain profile}"
arm=${1:?arm64 binary required}
intel=${2:?x86_64 binary required}
version=$(awk -F'"' '/^version = / {print $2; exit}' Cargo.toml)
bundle="小件工坊.app"
base="LittleWorkshop-$version-macos-universal"
for cmd in magick dmgbuild iconutil codesign xcrun; do command -v "$cmd" >/dev/null; done
test "$(lipo -archs "$arm")" = arm64
test "$(lipo -archs "$intel")" = x86_64
export MACOSX_DEPLOYMENT_TARGET=15.0
# Run on the signing host too, including the CPU not available to the CI host.
cargo test --release --locked --lib --bins
python3 -B scripts/native-licenses.py
grep -Fxq 'aarch64-apple-darwin, x86_64-apple-darwin' out/native-licenses.txt
mkdir -p dist out
stage=${WORKSHOP_MAC_STAGE:-$(mktemp -d "$PWD/out/mac-$version.XXXXXXXX")}
mkdir -p "$stage"
stage=$(cd "$stage" && pwd)
printf 'Signing stage %s\n' "$stage"
app="$stage/$bundle"
contents="$app/Contents"
resources="$contents/Resources"
target="$contents/MacOS/little-workshop"
dmg="$stage/$base.dmg"
test ! -e "dist/$base.dmg"
test ! -e "$app"
mkdir -p "$contents/MacOS" "$resources"/{en,zh_CN}.lproj "$stage/Workshop.iconset"
cp packaging/Info.plist "$contents/"
cp out/native-licenses.txt "$resources/native-licenses.txt"
photo="$contents/Helpers/PhotoCraft.app"
if [[ -n "${PHOTOCRAFT_ARCHIVE:-}" ]]; then
  python3 scripts/companion.py macos "$photo" --archive "$PHOTOCRAFT_ARCHIVE"
else
  python3 scripts/companion.py macos "$photo"
fi
for key in CFBundleShortVersionString CFBundleVersion; do
  plutil -replace "$key" -string "$version" "$contents/Info.plist"
done
plutil -lint "$contents/Info.plist"
cat > "$resources/en.lproj/InfoPlist.strings" <<'STRINGS'
"CFBundleDisplayName" = "Little Workshop";
"CFBundleName" = "Little Workshop";
"NSDownloadsFolderUsageDescription" = "Save the files you export to Downloads.";
STRINGS
cat > "$resources/zh_CN.lproj/InfoPlist.strings" <<'STRINGS'
"CFBundleDisplayName" = "小件工坊";
"CFBundleName" = "小件工坊";
"NSDownloadsFolderUsageDescription" = "将你主动导出的文件保存到下载文件夹。";
STRINGS
lipo -create "$arm" "$intel" -output "$target"
chmod 755 "$target"
lipo "$target" -verify_arch arm64
lipo "$target" -verify_arch x86_64
otool -arch all -L "$target" > "$stage/dependencies.txt"
if grep -E '^[[:space:]]+(/(opt|Users|Volumes)/|/usr/local/|@rpath/|@loader_path/)' "$stage/dependencies.txt"; then
  echo 'Unexpected external library dependency' >&2
  exit 1
fi
for size in 16 32 128 256 512; do
  for scale in 1 2; do
    dim=$((size * scale))
    mark=$(((dim * 824 + 512) / 1024))
    suffix=""
    if [[ $scale == 2 ]]; then suffix="@2x"; fi
    magick packaging/app.png -resize "${mark}x${mark}" -gravity center -background none -extent "${dim}x${dim}" \
      -strip "PNG32:$stage/Workshop.iconset/icon_${size}x${size}${suffix}.png"
  done
done
iconutil -c icns "$stage/Workshop.iconset" -o "$resources/Workshop.icns"
notarize() {
  local item=$1 receipt=$2
  xcrun notarytool submit "$item" --keychain-profile "$APPLE_KEYCHAIN_PROFILE" --wait --output-format json > "$receipt"
  cat "$receipt"
  test "$(plutil -extract status raw "$receipt")" = Accepted
}
codesign --force --options runtime --timestamp --sign "$APPLE_SIGNING_IDENTITY" "$app"
codesign --verify --strict --deep --all-architectures --verbose=2 "$app"
python3 -B tests/native.py "$target"
ditto -c -k --keepParent "$app" "$stage/application.zip"
notarize "$stage/application.zip" "$stage/app-result.json"
xcrun stapler staple "$app"
xcrun stapler validate "$app"
spctl --assess --type execute --verbose=2 "$app"
sips -s format png packaging/dmg.svg --out "$stage/background.png"
sed 's/width="560" height="284"/width="1120" height="568"/' packaging/dmg.svg > "$stage/background@2x.svg"
sips -s format png "$stage/background@2x.svg" --out "$stage/background@2x.png"
dmgbuild -s packaging/dmg.py -D "application=$app" -D "background=$stage/background.png" "小件工坊" "$dmg"
codesign --force --timestamp --sign "$APPLE_SIGNING_IDENTITY" "$dmg"
notarize "$dmg" "$stage/dmg-result.json"
xcrun stapler staple "$dmg"
xcrun stapler validate "$dmg"
spctl --assess --type open --context context:primary-signature --verbose=2 "$dmg"
hdiutil verify "$dmg"
cp "$dmg" "dist/$base.dmg"
shasum -a 256 "dist/$base.dmg"
