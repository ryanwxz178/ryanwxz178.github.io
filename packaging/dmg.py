"""Settings consumed by dmgbuild, with a localized Finder Applications alias."""
import os

application = defines['application']
app_name = os.path.basename(application)
files = [application]
symlinks = {'Applications': '/Applications'}
icon = os.path.join(application, 'Contents', 'Resources', 'Workshop.icns')
icon_locations = {app_name: (137, 129), 'Applications': (423, 129)}
# Do not set dmgbuild's hide_extensions: SetFile adds com.apple.FinderInfo after
# signing, which makes the notarized bundle fail strict code-signature checks.
background = defines['background']
window_rect = ((220, 190), (560, 284))
icon_size = 114
text_size = 14
format = 'UDZO'
compression_level = 9
