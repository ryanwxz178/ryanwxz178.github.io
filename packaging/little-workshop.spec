Name:           little-workshop
Version:        %{workshop_version}
Release:        1
Summary:        Local document, media and text tools
License:        LicenseRef-LittleWorkshop
URL:            https://ryanwxz178.github.io/
ExclusiveArch:  x86_64
Requires:       webkit2gtk4.1 >= 2.44
Requires:       xorg-x11-server-Xwayland
Requires:       vulkan-loader
Requires:       xdg-utils
Recommends:     mesa-vulkan-drivers

# The executable is already stripped and embeds the platform's license notices.
# Do not re-link or rewrite the tested binary during packaging.
%global debug_package %{nil}
%global __os_install_post %{nil}
%global _build_id_links none

%description
Little Workshop provides a bilingual tool catalog, search, favorites, image
editing with PhotoCraft and a collection of games. Website resources are
included and served on the device. Uses GPUI Kit and WebKitGTK.

%install
mkdir -p %{buildroot}
cp -a /payload/usr %{buildroot}/

%files
%{_bindir}/little-workshop
%{_datadir}/applications/little-workshop.desktop
%{_datadir}/icons/hicolor/*/apps/little-workshop.png
