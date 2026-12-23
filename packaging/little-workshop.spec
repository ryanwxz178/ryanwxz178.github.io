Name:           little-workshop
Version:        %{workshop_version}
Release:        1
Summary:        Local document, media and text tools
License:        LicenseRef-LittleWorkshop
URL:            https://ryanwxz178.github.io/
ExclusiveArch:  x86_64
Requires:       libxkbcommon-x11, libX11-xcb, libXcursor, libXrandr, libXi, libXinerama, libXfixes
Requires:       libglvnd-egl, libglvnd-glx, libwayland-client, libwayland-cursor, libwayland-egl, fontconfig
Requires:       xdg-desktop-portal
Recommends:     xdg-desktop-portal-gtk
Requires:       xorg-x11-server-Xwayland
Requires:       vulkan-loader
Requires:       xdg-utils
Recommends:     mesa-vulkan-drivers

# License notices are installed alongside the helper.
# Do not re-link or rewrite the tested binary during packaging.
%global debug_package %{nil}
%global __os_install_post %{nil}
%global _build_id_links none

%description
Little Workshop provides a bilingual tool catalog, search, favorites, image
editing with PhotoCraft and a collection of games. Its GPUI Kit interface
runs natively on X11 or XWayland.

%install
mkdir -p %{buildroot}
cp -a /payload/usr %{buildroot}/

%files
%{_bindir}/little-workshop
%{_datadir}/applications/little-workshop.desktop
%{_datadir}/icons/hicolor/*/apps/little-workshop.png
/usr/lib/little-workshop
